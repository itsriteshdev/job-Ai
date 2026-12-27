import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import type { PrismaClient } from '@prisma/client';
import { getEnv } from '../../config/env';
import { ApiError } from '../../utils/apiError';
import { LangSmithTracingService } from '../../services/ai/langsmith.service';
import {
  jobAnalysisQueue,
  type JobAnalysisQueuePayload,
} from '../../services/queue/jobAnalysis.queue';
import {
  JOB_ANALYSIS_SYSTEM_INSTRUCTION,
  buildJobAnalysisPrompt,
} from './jobAnalysis.prompt';
import { JobAnalysisRepository } from './jobAnalysis.repository';
import { aiJobAnalysisSchema } from './jobAnalysis.schema';
import type { JobAnalysisAiClient, JobAnalysisAiResult } from './jobAnalysis.types';

export class JobAnalysisValidationError extends Error {
  public readonly fields: string[];
  public readonly retryCount: number;
  constructor(fields: string[], retryCount: number) {
    super('AI job analysis response failed structured schema validation.');
    this.name = 'JobAnalysisValidationError';
    this.fields = fields;
    this.retryCount = retryCount;
  }
}

export function hashJobDescription(description: string): string {
  const normalized = description.replace(/\r\n/g, '\n').trim();
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

/**
 * Official Google GenAI SDK (@google/genai) client for Job Description Analysis.
 * Keeps credentials strictly backend-only with configurable model, timeouts, and retries.
 */
export class GeminiJobAnalysisClient implements JobAnalysisAiClient {
  async analyzeJobDescription(params: {
    title: string;
    companyName: string;
    location: string | null;
    description: string;
  }): Promise<JobAnalysisAiResult> {
    const env = getEnv();
    if (!env.GEMINI_API_KEY) {
      throw ApiError.internal(
        'Gemini API key is not configured on the server. Set GEMINI_API_KEY in backend/.env.'
      );
    }

    const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
    const modelName = env.GEMINI_MODEL;
    const maxRetries = env.JOB_ANALYSIS_MAX_RETRIES;
    const prompt = buildJobAnalysisPrompt(params);
    const startedAt = Date.now();

    let lastFields: string[] = [];
    let attempt = 0;

    while (attempt <= maxRetries) {
      try {
        const timeoutPromise = new Promise<never>((_, reject) => {
          setTimeout(
            () => reject(new ApiError(504, 'AI_TIMEOUT', 'Job analysis request timed out.')),
            env.GEMINI_TIMEOUT_MS
          );
        });

        const response = await Promise.race([
          ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
              systemInstruction: JOB_ANALYSIS_SYSTEM_INSTRUCTION,
              temperature: 0,
              responseMimeType: 'application/json',
            },
          }),
          timeoutPromise,
        ]);

        const rawText = response.text?.trim() ?? '';
        const cleaned = rawText
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/, '');

        let parsed: unknown;
        try {
          parsed = JSON.parse(cleaned);
        } catch {
          lastFields = ['json_parse'];
          attempt += 1;
          continue;
        }

        const validated = aiJobAnalysisSchema.safeParse(parsed);
        if (!validated.success) {
          lastFields = validated.error.issues.map((i) => i.path.join('.') || 'root');
          attempt += 1;
          continue;
        }

        const usage = response.usageMetadata;
        return {
          data: validated.data,
          modelName,
          processingMs: Date.now() - startedAt,
          promptTokens: usage?.promptTokenCount ?? null,
          completionTokens: usage?.candidatesTokenCount ?? null,
          totalTokens: usage?.totalTokenCount ?? null,
          retryCount: attempt,
        };
      } catch (err) {
        if (err instanceof ApiError && err.code === 'AI_TIMEOUT') {
          throw err;
        }
        if (attempt >= maxRetries) {
          throw new ApiError(
            502,
            'AI_ANALYSIS_FAILED',
            'Unable to complete AI job description analysis. Please try again.'
          );
        }
        attempt += 1;
      }
    }

    throw new JobAnalysisValidationError(lastFields, Math.max(0, attempt - 1));
  }
}

export interface JobAnalysisServiceDeps {
  aiClient?: JobAnalysisAiClient;
  tracer?: LangSmithTracingService;
}

export class JobAnalysisService {
  private readonly repo: JobAnalysisRepository;
  private readonly aiClient: JobAnalysisAiClient;
  private readonly tracer: LangSmithTracingService;

  constructor(prisma: PrismaClient, deps?: JobAnalysisServiceDeps) {
    this.repo = new JobAnalysisRepository(prisma);
    this.aiClient = deps?.aiClient ?? new GeminiJobAnalysisClient();
    this.tracer = deps?.tracer ?? new LangSmithTracingService(prisma);
    if (!deps?.tracer) {
      this.tracer.attachPrisma(prisma);
    }
  }

  private validateAndTruncateDescription(description: string | null | undefined): string {
    const trimmed = (description ?? '').trim();
    if (trimmed.length < 30) {
      throw ApiError.badRequest(
        'Job description is too short to analyze meaningfully (minimum 30 characters required).',
        undefined,
        'INSUFFICIENT_JOB_DESCRIPTION'
      );
    }
    const maxLen = getEnv().JOB_ANALYSIS_MAX_DESCRIPTION_LENGTH;
    return trimmed.slice(0, maxLen);
  }

  async runAnalysisJob(payload: JobAnalysisQueuePayload) {
    const job = await this.repo.findAuthorizedJob(payload.jobId, payload.tenantId);
    if (!job) {
      throw ApiError.notFound('Job not found.');
    }

    const description = this.validateAndTruncateDescription(job.description);
    const startedAt = Date.now();
    const modelName = getEnv().GEMINI_MODEL;

    await this.repo.markStatus(
      payload.analysisId,
      job.id,
      payload.descriptionHash,
      'PROCESSING'
    );

    try {
      const aiResult = await this.aiClient.analyzeJobDescription({
        title: job.title,
        companyName: job.companyName,
        location: job.location,
        description,
      });

      const langsmithRunId = await this.tracer.recordJobAnalysisRun({
        modelName: aiResult.modelName,
        processingMs: aiResult.processingMs,
        status: 'success',
        promptTokens: aiResult.promptTokens,
        completionTokens: aiResult.completionTokens,
        totalTokens: aiResult.totalTokens,
        retryCount: aiResult.retryCount,
        userId: payload.requestedByUserId,
        tenantId: payload.tenantId,
        jobId: job.id,
        descriptionLength: description.length,
      });

      return this.repo.saveCompletedAnalysis({
        analysisId: payload.analysisId,
        job,
        descriptionHash: payload.descriptionHash,
        data: aiResult.data,
        modelName: aiResult.modelName,
        processingMs: aiResult.processingMs,
        promptTokens: aiResult.promptTokens,
        completionTokens: aiResult.completionTokens,
        totalTokens: aiResult.totalTokens,
        retryCount: aiResult.retryCount,
        langsmithRunId,
      });
    } catch (err) {
      const processingMs = Date.now() - startedAt;

      if (err instanceof JobAnalysisValidationError) {
        const langsmithRunId = await this.tracer.recordJobAnalysisRun({
          modelName,
          processingMs,
          status: 'validation_failed',
          retryCount: err.retryCount,
          validationFailureCount: err.fields.length,
          validationFields: err.fields.slice(0, 10),
          errorCode: 'AI_VALIDATION_FAILED',
          userId: payload.requestedByUserId,
          tenantId: payload.tenantId,
          jobId: job.id,
          descriptionLength: description.length,
        });

        await this.repo.markStatus(
          payload.analysisId,
          job.id,
          payload.descriptionHash,
          'FAILED',
          {
            errorMessage:
              'The AI returned an invalid analysis format. Please try again.',
            processingMs,
            retryCount: err.retryCount,
            langsmithRunId,
          }
        );
        throw new ApiError(
          502,
          'AI_VALIDATION_FAILED',
          'AI job analysis returned invalid structured data. Please retry.'
        );
      }

      const message =
        err instanceof ApiError
          ? err.message
          : 'Failed to analyze job description. Please try again.';
      const code = err instanceof ApiError ? err.code : 'AI_ANALYSIS_FAILED';

      const langsmithRunId = await this.tracer.recordJobAnalysisRun({
        modelName,
        processingMs,
        status: 'failure',
        retryCount: 0,
        errorCode: code,
        userId: payload.requestedByUserId,
        tenantId: payload.tenantId,
        jobId: job.id,
        descriptionLength: description.length,
      });

      await this.repo.markStatus(
        payload.analysisId,
        job.id,
        payload.descriptionHash,
        'FAILED',
        {
          errorMessage: message,
          processingMs,
          langsmithRunId,
        }
      );

      throw err instanceof ApiError ? err : ApiError.internal(message);
    }
  }

  async analyzeJob(
    jobId: string,
    userId: string,
    tenantId: string,
    options?: { forceReanalyze?: boolean; sync?: boolean }
  ) {
    const job = await this.repo.findAuthorizedJob(jobId, tenantId);
    if (!job) {
      throw ApiError.notFound('Job not found.');
    }

    const description = this.validateAndTruncateDescription(job.description);
    const descriptionHash = hashJobDescription(description);
    const existing = await this.repo.findByJobAndHash(job.id, descriptionHash);

    // Cost & performance optimization: reuse completed analysis when description has not changed!
    if (existing && existing.status === 'COMPLETED' && !options?.forceReanalyze) {
      return {
        analysis: { ...existing, job: this.pickJobSummary(job) },
        cached: true,
        mode: 'cache',
      };
    }

    const pendingRecord = await this.repo.createOrResetPending({
      jobId: job.id,
      descriptionHash,
      modelName: getEnv().GEMINI_MODEL,
    });

    const payload: JobAnalysisQueuePayload = {
      analysisId: pendingRecord.id,
      jobId: job.id,
      tenantId,
      requestedByUserId: userId,
      descriptionHash,
      forceReanalyze: Boolean(options?.forceReanalyze),
    };

    // If explicitly requested async AND Redis is configured, enqueue on BullMQ.
    if (options?.sync === false && jobIngestionQueueAvailable()) {
      const dispatch = await jobAnalysisQueue.enqueue(payload, async (p) => {
        await this.runAnalysisJob(p);
      });
      return {
        analysis: { ...pendingRecord, skills: [], requirements: [], job: this.pickJobSummary(job) },
        cached: false,
        mode: dispatch.mode,
      };
    }

    // Synchronous execution (or inline fallback)
    const completed = await this.runAnalysisJob(payload);
    return {
      analysis: { ...completed, job: this.pickJobSummary(job) },
      cached: false,
      mode: 'sync',
    };
  }

  async getLatestAnalysis(jobId: string, tenantId: string) {
    const job = await this.repo.findAuthorizedJob(jobId, tenantId);
    if (!job) {
      throw ApiError.notFound('Job not found.');
    }

    const currentHash = hashJobDescription(job.description ?? '');
    const latest = await this.repo.findLatestSuccessful(job.id);
    if (!latest) {
      return {
        job: this.pickJobSummary(job),
        analysis: null,
        stale: false,
      };
    }

    return {
      job: this.pickJobSummary(job),
      analysis: latest,
      stale: latest.descriptionHash !== currentHash,
    };
  }

  async getHistory(jobId: string, tenantId: string) {
    const job = await this.repo.findAuthorizedJob(jobId, tenantId);
    if (!job) {
      throw ApiError.notFound('Job not found.');
    }

    const history = await this.repo.listHistory(job.id);
    return { job: this.pickJobSummary(job), history };
  }

  async getAnalysisById(analysisId: string, tenantId: string) {
    const record = await this.repo.findByIdAuthorized(analysisId, tenantId);
    if (!record) {
      throw ApiError.notFound('Job analysis not found.');
    }

    const currentHash = hashJobDescription(record.job.description ?? '');
    const { tenantId: _tid, description: _desc, ...jobSummary } = record.job;
    return {
      ...record,
      job: jobSummary,
      stale: record.descriptionHash !== currentHash,
    };
  }

  private pickJobSummary(job: any) {
    return {
      id: job.id,
      title: job.title,
      companyName: job.companyName,
      location: job.location,
      remoteType: job.remoteType,
      employmentType: job.employmentType,
      jobUrl: job.jobUrl,
      sourceName: job.sourceName,
    };
  }
}

function jobIngestionQueueAvailable(): boolean {
  return jobAnalysisQueue.isRedisConfigured();
}
