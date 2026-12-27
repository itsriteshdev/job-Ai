import crypto from 'node:crypto';
import { Client } from 'langsmith';
import type { AIExecutionStatus, AIWorkflowType, PrismaClient } from '@prisma/client';
import { getEnv } from '../../config/env';
import { logger } from '../../config/logger';
import {
  classifyErrorCategory,
  pseudonymizeId,
  redactSensitiveData,
  redactString,
} from '../../modules/observability/redactor';
import type {
  LangSmithIntegrationStatus,
  UnifiedWorkflowTraceInput,
  WorkflowSpanEvent,
} from '../../modules/observability/observability.types';

export interface ExtractionTraceEvent {
  workflowName: string;
  modelName: string;
  processingMs: number;
  status: 'success' | 'failure' | 'ocr_required' | 'validation_failed';
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
  validationFailureCount?: number;
  validationFields?: string[];
  errorCode?: string;
  userId: string;
  tenantId: string;
  fileType: 'PDF' | 'DOCX';
  rawTextLength: number;
}

export interface JobAnalysisTraceEvent {
  modelName: string;
  processingMs: number;
  status: 'success' | 'failure' | 'validation_failed';
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
  retryCount: number;
  validationFailureCount?: number;
  validationFields?: string[];
  errorCode?: string;
  userId: string;
  tenantId: string;
  jobId: string;
  descriptionLength: number;
}

export interface ResumeGenerationTraceEvent {
  modelName: string;
  processingMs: number;
  status: 'success' | 'failure' | 'validation_failed';
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
  retryCount: number;
  validationWarningCount?: number;
  errorCode?: string;
  userId: string;
  tenantId: string;
  jobId: string;
}

export interface SkillMatchingTraceEvent {
  modelName: string;
  processingMs: number;
  status: 'success' | 'failure';
  usedEmbeddings: boolean;
  overallScore?: number;
  matchedCount?: number;
  partialCount?: number;
  missingCount?: number;
  errorCode?: string;
  userId: string;
  tenantId: string;
  jobId: string;
}

// Process-wide health state (safe operational timestamps/errors — never credentials)
let lastSuccessfulTraceAt: string | null = null;
let lastIntegrationError: string | null = null;
let lastIntegrationErrorAt: string | null = null;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('LangSmith request timed out')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function mapLegacyStatus(status: string): AIExecutionStatus {
  const s = status.toLowerCase();
  if (s === 'success') return 'SUCCESS';
  if (s === 'ocr_required') return 'OCR_REQUIRED';
  if (s === 'validation_failed') return 'VALIDATION_FAILED';
  if (s.includes('timeout')) return 'TIMEOUT';
  if (s.includes('rate_limit')) return 'RATE_LIMITED';
  return 'FAILED';
}

export function resolveLangSmithProjectName(): string {
  const env = getEnv();
  if (env.NODE_ENV === 'production') {
    return env.LANGSMITH_PROJECT_PROD;
  }
  if (env.NODE_ENV === 'test') {
    return env.LANGSMITH_PROJECT_TEST;
  }
  return env.LANGSMITH_PROJECT?.trim() || env.LANGSMITH_PROJECT_DEV;
}

export function buildLangSmithProjectUrl(projectName: string): string | null {
  const env = getEnv();
  const base = env.LANGSMITH_ENDPOINT.includes('eu.api.smith')
    ? 'https://eu.smith.langchain.com'
    : 'https://smith.langchain.com';
  return `${base}/o/default/projects/p/${encodeURIComponent(projectName)}`;
}

/**
 * Shared, privacy-safe LangSmith SDK tracing & telemetry service.
 * - Uses official `langsmith` Client with parent-child run hierarchies.
 * - NEVER logs passwords, API keys, JWTs, raw resume files, emails, phones, or PII.
 * - Persists anonymized execution & daily usage metrics in PostgreSQL when Prisma is supplied.
 * - Fails gracefully so AI workflows keep running if LangSmith is temporarily unavailable.
 */
export class LangSmithTracingService {
  private client: Client | null = null;
  private prisma: PrismaClient | null = null;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma ?? null;
  }

  public attachPrisma(prisma: PrismaClient): void {
    this.prisma = prisma;
  }

  private getProjectName(): string {
    return resolveLangSmithProjectName();
  }

  private getClient(): Client | null {
    const env = getEnv();
    if (!env.LANGSMITH_TRACING || !env.LANGSMITH_API_KEY) {
      return null;
    }
    if (env.NODE_ENV === 'test' && process.env.LANGSMITH_ALLOW_IN_TEST !== 'true') {
      return null;
    }
    if (!this.client) {
      this.client = new Client({
        apiKey: env.LANGSMITH_API_KEY,
        apiUrl: env.LANGSMITH_ENDPOINT.replace(/\/$/, ''),
        callerOptions: { maxRetries: 0 },
        timeout_ms: 4000,
      });
    }
    return this.client;
  }

  public getIntegrationStatus(): LangSmithIntegrationStatus {
    const env = getEnv();
    const activeProject = this.getProjectName();
    const configured = Boolean(env.LANGSMITH_TRACING && env.LANGSMITH_API_KEY);
    const connected =
      configured &&
      Boolean(lastSuccessfulTraceAt) &&
      (!lastIntegrationErrorAt ||
        new Date(lastSuccessfulTraceAt!).getTime() >= new Date(lastIntegrationErrorAt).getTime());

    return {
      tracingEnabled: env.LANGSMITH_TRACING,
      configured,
      connected,
      status: !configured ? 'NOT_CONFIGURED' : connected ? 'CONNECTED' : 'DISCONNECTED',
      activeProject,
      environment: env.NODE_ENV,
      endpoint: env.LANGSMITH_ENDPOINT,
      projectUrl: configured ? buildLangSmithProjectUrl(activeProject) : null,
      lastSuccessfulTraceAt,
      lastError: lastIntegrationError,
      lastErrorAt: lastIntegrationErrorAt,
    };
  }

  public async sendVerificationPing(): Promise<{
    ok: boolean;
    project: string;
    runId: string | null;
    error: string | null;
  }> {
    const client = this.getClient();
    const project = this.getProjectName();
    if (!client) {
      return {
        ok: false,
        project,
        runId: null,
        error: 'LANGSMITH_TRACING is disabled or LANGSMITH_API_KEY is missing.',
      };
    }

    const runId = crypto.randomUUID();
    const now = Date.now();
    try {
      await client.createRun({
        id: runId,
        name: 'jobpilot_langsmith_health_check',
        run_type: 'chain',
        project_name: project,
        start_time: now - 10,
        end_time: now,
        inputs: { check: 'connectivity_verification', piiIncluded: false },
        outputs: { status: 'ok', service: 'jobpilot-ai-backend' },
        extra: {
          metadata: {
            environment: getEnv().NODE_ENV,
            phase: 7,
          },
        },
      });
      lastSuccessfulTraceAt = new Date().toISOString();
      lastIntegrationError = null;
      lastIntegrationErrorAt = null;
      return { ok: true, project, runId, error: null };
    } catch (err: any) {
      const safeErr = redactString(err?.message ?? 'LangSmith connectivity check failed', 200);
      lastIntegrationError = safeErr;
      lastIntegrationErrorAt = new Date().toISOString();
      return { ok: false, project, runId: null, error: safeErr };
    }
  }

  /**
   * Unified parent-child workflow trace recorder (LangSmith SDK + PostgreSQL metrics).
   */
  async recordWorkflowTrace(input: UnifiedWorkflowTraceInput): Promise<string | null> {
    const env = getEnv();
    const projectName = this.getProjectName();
    const userHash = pseudonymizeId(input.userId);
    const tenantHash = pseudonymizeId(input.tenantId);
    const provider = input.provider ?? 'google-gemini';
    const errorCategory = classifyErrorCategory(input.errorCategory, input.status);
    const safeErrorMessage = input.errorMessage ? redactString(input.errorMessage, 480) : null;
    const redactedMeta = redactSensitiveData(input.metadata ?? {}) as Record<string, unknown>;

    const isSuccess = input.status === 'SUCCESS';
    const promptTokens = typeof input.promptTokens === 'number' ? input.promptTokens : null;
    const completionTokens =
      typeof input.completionTokens === 'number' ? input.completionTokens : null;
    const totalTokens = typeof input.totalTokens === 'number' ? input.totalTokens : null;
    const tokenReported = totalTokens !== null;

    let langsmithRunId: string | null = null;
    const client = this.getClient();

    if (client) {
      const rootRunId = crypto.randomUUID();
      const endMs = Date.now();
      const startMs = Math.max(0, endMs - Math.max(0, input.durationMs));
      const rootStartIso = new Date(startMs).toISOString();
      const rootEndIso = new Date(endMs).toISOString();

      try {
        await withTimeout(
          client.createRun({
            id: rootRunId,
            name: input.workflowName,
            run_type: 'chain',
            project_name: projectName,
            start_time: rootStartIso,
            end_time: rootEndIso,
            inputs: redactSensitiveData({
              workflowType: input.workflowType,
              workflowVersion: input.workflowVersion,
              provider,
              modelName: input.modelName,
              ...redactedMeta,
            }) as Record<string, unknown>,
            outputs: isSuccess
              ? {
                  status: input.status,
                  durationMs: input.durationMs,
                  promptTokens,
                  completionTokens,
                  totalTokens,
                  tokenUsageAvailable: tokenReported,
                }
              : undefined,
            error: !isSuccess ? safeErrorMessage ?? errorCategory : undefined,
            extra: {
              metadata: {
                environment: env.NODE_ENV,
                workflowType: input.workflowType,
                workflowVersion: input.workflowVersion,
                provider,
                modelName: input.modelName,
                status: input.status,
                errorCategory,
                userHash,
                tenantHash,
                tokenUsageAvailable: tokenReported,
              },
            },
          }),
          4000
        );

        // Emit child spans linked to rootRunId for structured parent-child trace inspection
        const children: WorkflowSpanEvent[] = input.children ?? [];
        for (let i = 0; i < children.length; i++) {
          const child = children[i];
          const childEnd = startMs + Math.min(input.durationMs, (i + 1) * Math.max(1, child.durationMs));
          const childStart = Math.max(startMs, childEnd - Math.max(1, child.durationMs));
          await withTimeout(
            client.createRun({
              id: crypto.randomUUID(),
              parent_run_id: rootRunId,
              name: child.name,
              run_type: child.runType,
              project_name: projectName,
              start_time: new Date(childStart).toISOString(),
              end_time: new Date(childEnd).toISOString(),
              inputs: redactSensitiveData(child.inputs ?? {}) as Record<string, unknown>,
              outputs: redactSensitiveData(child.outputs ?? {}) as Record<string, unknown>,
              error: child.error ? redactString(child.error, 300) : undefined,
              extra: {
                metadata: {
                  environment: env.NODE_ENV,
                  modelName: input.modelName,
                  userHash,
                  tenantHash,
                },
              },
            }),
            4000
          );
        }

        langsmithRunId = rootRunId;
        lastSuccessfulTraceAt = new Date().toISOString();
        lastIntegrationError = null;
        lastIntegrationErrorAt = null;
      } catch (err: any) {
        const safeErr = redactString(err?.message ?? 'LangSmith trace submission failed', 200);
        lastIntegrationError = safeErr;
        lastIntegrationErrorAt = new Date().toISOString();
        logger.warn('LangSmith tracing unavailable; continuing gracefully', {
          workflow: input.workflowName,
          environment: env.NODE_ENV,
        });
      }
    }

    // Persist anonymized execution record & daily rollup metric in PostgreSQL when available
    if (this.prisma) {
      const dateBucket = new Date().toISOString().slice(0, 10);
      const traceUrl = langsmithRunId
        ? `${buildLangSmithProjectUrl(projectName)}?peek=${encodeURIComponent(langsmithRunId)}`
        : null;

      try {
        await this.prisma.aIWorkflowExecution.create({
          data: {
            tenantId: input.tenantId,
            userId: input.userId,
            userHash,
            workflowType: input.workflowType,
            workflowName: input.workflowName,
            workflowVersion: input.workflowVersion,
            status: input.status,
            provider,
            modelName: input.modelName,
            environment: env.NODE_ENV,
            durationMs: Math.max(0, Math.round(input.durationMs)),
            promptTokens,
            completionTokens,
            totalTokens,
            errorCategory: isSuccess ? null : errorCategory,
            errorMessage: isSuccess ? null : safeErrorMessage,
            langsmithRunId,
            langsmithTraceUrl: traceUrl,
            metadata: redactedMeta as any,
          },
        });

        await this.prisma.aIUsageMetric.upsert({
          where: {
            tenantId_dateBucket_workflowType_modelName_environment: {
              tenantId: input.tenantId,
              dateBucket,
              workflowType: input.workflowType,
              modelName: input.modelName,
              environment: env.NODE_ENV,
            },
          },
          create: {
            tenantId: input.tenantId,
            dateBucket,
            workflowType: input.workflowType,
            modelName: input.modelName,
            environment: env.NODE_ENV,
            totalRequests: 1,
            successCount: isSuccess ? 1 : 0,
            failureCount: isSuccess ? 0 : 1,
            totalDurationMs: Math.max(0, Math.round(input.durationMs)),
            tokenReportedCount: tokenReported ? 1 : 0,
            totalPromptTokens: promptTokens ?? 0,
            totalCompletionTokens: completionTokens ?? 0,
            totalTokens: totalTokens ?? 0,
          },
          update: {
            totalRequests: { increment: 1 },
            successCount: { increment: isSuccess ? 1 : 0 },
            failureCount: { increment: isSuccess ? 0 : 1 },
            totalDurationMs: { increment: Math.max(0, Math.round(input.durationMs)) },
            tokenReportedCount: { increment: tokenReported ? 1 : 0 },
            totalPromptTokens: { increment: promptTokens ?? 0 },
            totalCompletionTokens: { increment: completionTokens ?? 0 },
            totalTokens: { increment: totalTokens ?? 0 },
          },
        });
      } catch {
        // Never break user workflows if observability persistence fails transiently
        logger.warn('Failed to persist AI observability metric; continuing gracefully', {
          workflow: input.workflowName,
        });
      }
    }

    return langsmithRunId;
  }

  // Backward-compatible typed wrappers routing into unified recordWorkflowTrace()

  async recordExtractionRun(event: ExtractionTraceEvent): Promise<string | null> {
    const mapped = mapLegacyStatus(event.status);
    return this.recordWorkflowTrace({
      workflowType: 'RESUME_EXTRACTION' as AIWorkflowType,
      workflowName: event.workflowName || 'resume_structured_extraction',
      workflowVersion: '2.0.0',
      modelName: event.modelName,
      status: mapped,
      durationMs: event.processingMs,
      promptTokens: event.promptTokens,
      completionTokens: event.completionTokens,
      totalTokens: event.totalTokens,
      errorCategory: event.errorCode ?? (mapped === 'SUCCESS' ? null : mapped),
      errorMessage: event.errorCode ?? null,
      userId: event.userId,
      tenantId: event.tenantId,
      metadata: {
        fileType: event.fileType,
        rawTextLength: event.rawTextLength,
        validationFailureCount: event.validationFailureCount ?? 0,
        validationFields: event.validationFields ?? [],
      },
      children: [
        {
          name: 'resume_text_extraction',
          runType: 'tool',
          durationMs: Math.max(1, Math.round(event.processingMs * 0.25)),
          inputs: { fileType: event.fileType },
          outputs: { rawTextLength: event.rawTextLength },
        },
        {
          name: 'gemini_structured_resume_parse',
          runType: 'llm',
          durationMs: Math.max(1, Math.round(event.processingMs * 0.75)),
          inputs: { model: event.modelName, rawTextLength: event.rawTextLength },
          outputs: { status: event.status, totalTokens: event.totalTokens ?? null },
          error: mapped !== 'SUCCESS' ? event.errorCode ?? mapped : undefined,
        },
      ],
    });
  }

  async recordJobAnalysisRun(event: JobAnalysisTraceEvent): Promise<string | null> {
    const mapped = mapLegacyStatus(event.status);
    return this.recordWorkflowTrace({
      workflowType: 'JOB_ANALYSIS' as AIWorkflowType,
      workflowName: 'job_description_analysis',
      workflowVersion: '4.0.0',
      modelName: event.modelName,
      status: mapped,
      durationMs: event.processingMs,
      promptTokens: event.promptTokens,
      completionTokens: event.completionTokens,
      totalTokens: event.totalTokens,
      errorCategory: event.errorCode ?? (mapped === 'SUCCESS' ? null : mapped),
      errorMessage: event.errorCode ?? null,
      userId: event.userId,
      tenantId: event.tenantId,
      metadata: {
        jobHash: pseudonymizeId(event.jobId),
        descriptionLength: event.descriptionLength,
        retryCount: event.retryCount,
        validationFailureCount: event.validationFailureCount ?? 0,
      },
      children: [
        {
          name: 'gemini_jd_extraction',
          runType: 'llm',
          durationMs: Math.max(1, event.processingMs),
          inputs: { descriptionLength: event.descriptionLength, retryCount: event.retryCount },
          outputs: { status: event.status, totalTokens: event.totalTokens ?? null },
          error: mapped !== 'SUCCESS' ? event.errorCode ?? mapped : undefined,
        },
      ],
    });
  }

  async recordSkillMatchingRun(event: SkillMatchingTraceEvent): Promise<string | null> {
    const mapped = mapLegacyStatus(event.status);
    return this.recordWorkflowTrace({
      workflowType: 'SKILL_MATCHING' as AIWorkflowType,
      workflowName: 'ai_skill_matching',
      workflowVersion: '5.0.0',
      provider: event.usedEmbeddings ? 'google-gemini-embedding' : 'deterministic-taxonomy',
      modelName: event.modelName,
      status: mapped,
      durationMs: event.processingMs,
      errorCategory: event.errorCode ?? (mapped === 'SUCCESS' ? null : mapped),
      errorMessage: event.errorCode ?? null,
      userId: event.userId,
      tenantId: event.tenantId,
      metadata: {
        jobHash: pseudonymizeId(event.jobId),
        usedEmbeddings: event.usedEmbeddings,
        overallScore: event.overallScore ?? null,
        matchedCount: event.matchedCount ?? 0,
        partialCount: event.partialCount ?? 0,
        missingCount: event.missingCount ?? 0,
      },
      children: [
        {
          name: 'skill_normalization_and_scoring',
          runType: 'tool',
          durationMs: Math.max(1, event.processingMs),
          inputs: { usedEmbeddings: event.usedEmbeddings },
          outputs: {
            overallScore: event.overallScore ?? null,
            matchedCount: event.matchedCount ?? 0,
            missingCount: event.missingCount ?? 0,
          },
        },
      ],
    });
  }

  async recordResumeGenerationRun(event: ResumeGenerationTraceEvent): Promise<string | null> {
    const mapped = mapLegacyStatus(event.status);
    return this.recordWorkflowTrace({
      workflowType: 'RESUME_GENERATION' as AIWorkflowType,
      workflowName: 'ai_resume_generation',
      workflowVersion: '6.0.0',
      modelName: event.modelName,
      status: mapped,
      durationMs: event.processingMs,
      promptTokens: event.promptTokens,
      completionTokens: event.completionTokens,
      totalTokens: event.totalTokens,
      errorCategory: event.errorCode ?? (mapped === 'SUCCESS' ? null : mapped),
      errorMessage: event.errorCode ?? null,
      userId: event.userId,
      tenantId: event.tenantId,
      metadata: {
        jobHash: pseudonymizeId(event.jobId),
        retryCount: event.retryCount,
        validationWarningCount: event.validationWarningCount ?? 0,
      },
      children: [
        {
          name: 'gemini_tailored_content_generation',
          runType: 'llm',
          durationMs: Math.max(1, Math.round(event.processingMs * 0.8)),
          inputs: { model: event.modelName, retryCount: event.retryCount },
          outputs: { status: event.status, totalTokens: event.totalTokens ?? null },
          error: mapped !== 'SUCCESS' ? event.errorCode ?? mapped : undefined,
        },
        {
          name: 'factuality_guard_and_ats_optimizer',
          runType: 'tool',
          durationMs: Math.max(1, Math.round(event.processingMs * 0.2)),
          inputs: { warningCheck: true },
          outputs: { validationWarningCount: event.validationWarningCount ?? 0 },
        },
      ],
    });
  }
}

// Shared singleton helper for health pings & module status checks
export const sharedLangSmithTracer = new LangSmithTracingService();
