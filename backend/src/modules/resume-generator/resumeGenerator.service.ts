import { GoogleGenAI } from '@google/genai';
import type { PrismaClient } from '@prisma/client';
import { getEnv } from '../../config/env';
import { ApiError } from '../../utils/apiError';
import { LangSmithTracingService } from '../../services/ai/langsmith.service';
import {
  createStorageService,
  type PrivateStorageService,
} from '../../services/storage/privateStorage.service';
import {
  RESUME_GENERATOR_SYSTEM_INSTRUCTION,
  buildResumeGenerationPrompt,
} from './resumeGenerator.prompt';
import { aiResumeOutputSchema, resumeContentSchema } from './resumeGenerator.schema';
import { validateAndAssembleResumeContent } from './resumeContentValidator';
import { evaluateAtsOptimization } from './resumeOptimizer.service';
import { PuppeteerResumePdfRenderer, renderResumeHtml } from './resumePdf.service';
import { ResumeGeneratorRepository } from './resumeGenerator.repository';
import type {
  JobContextSnapshot,
  ResumeContent,
  ResumeGeneratorAiClient,
  ResumeGeneratorAiResult,
  ResumePdfRenderer,
  ResumeTemplateKey,
  VerifiedCandidateSnapshot,
} from './resumeGenerator.types';

export class GeminiResumeGeneratorClient implements ResumeGeneratorAiClient {
  async generateResumeContent(
    candidate: VerifiedCandidateSnapshot,
    jobContext: JobContextSnapshot
  ): Promise<ResumeGeneratorAiResult> {
    const env = getEnv();
    if (!env.GEMINI_API_KEY) {
      throw ApiError.internal(
        'Gemini API key is not configured on the server. Set GEMINI_API_KEY in backend/.env.'
      );
    }

    const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
    const modelName = env.GEMINI_MODEL;
    const maxRetries = env.RESUME_GEN_MAX_RETRIES;
    const prompt = buildResumeGenerationPrompt(candidate, jobContext);
    const startedAt = Date.now();

    let attempt = 0;
    while (attempt <= maxRetries) {
      try {
        const timeoutPromise = new Promise<never>((_, reject) => {
          setTimeout(
            () => reject(new ApiError(504, 'AI_TIMEOUT', 'Resume generation timed out.')),
            env.GEMINI_TIMEOUT_MS
          );
        });

        const response = await Promise.race([
          ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
              systemInstruction: RESUME_GENERATOR_SYSTEM_INSTRUCTION,
              temperature: 0.2,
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
          attempt += 1;
          continue;
        }

        const validated = aiResumeOutputSchema.safeParse(parsed);
        if (!validated.success) {
          attempt += 1;
          continue;
        }

        return {
          content: validated.data as unknown as Partial<ResumeContent>,
          modelName,
          processingMs: Date.now() - startedAt,
          promptTokens: response.usageMetadata?.promptTokenCount ?? null,
          completionTokens: response.usageMetadata?.candidatesTokenCount ?? null,
          totalTokens: response.usageMetadata?.totalTokenCount ?? null,
          retryCount: attempt,
        };
      } catch (err) {
        if (err instanceof ApiError) throw err;
        attempt += 1;
        if (attempt > maxRetries) {
          throw new ApiError(
            502,
            'AI_RESUME_GENERATION_FAILED',
            'Unable to generate tailored resume content. Please retry shortly.'
          );
        }
      }
    }

    throw new ApiError(
      502,
      'AI_VALIDATION_FAILED',
      'AI resume generator returned invalid structured output. Please retry.'
    );
  }
}

export interface ResumeGeneratorServiceDeps {
  aiClient?: ResumeGeneratorAiClient;
  storage?: PrivateStorageService;
  pdfRenderer?: ResumePdfRenderer;
  tracer?: LangSmithTracingService;
}

export class ResumeGeneratorService {
  private readonly repo: ResumeGeneratorRepository;
  private readonly aiClient: ResumeGeneratorAiClient;
  private readonly storage: PrivateStorageService;
  private readonly pdfRenderer: ResumePdfRenderer;
  private readonly tracer: LangSmithTracingService;

  constructor(private readonly prisma: PrismaClient, deps?: ResumeGeneratorServiceDeps) {
    this.repo = new ResumeGeneratorRepository(prisma);
    this.aiClient = deps?.aiClient ?? new GeminiResumeGeneratorClient();
    this.storage = deps?.storage ?? createStorageService();
    this.pdfRenderer = deps?.pdfRenderer ?? new PuppeteerResumePdfRenderer();
    this.tracer = deps?.tracer ?? new LangSmithTracingService(prisma);
    if (!deps?.tracer) {
      this.tracer.attachPrisma(prisma);
    }
  }

  private async loadVerifiedCandidate(userId: string, tenantId: string): Promise<VerifiedCandidateSnapshot> {
    const [user, profile, skills, experiences, projects, educations, certifications] =
      await Promise.all([
        this.prisma.user.findUniqueOrThrow({
          where: { id: userId },
          select: { name: true, email: true },
        }),
        this.prisma.candidateProfile.findUnique({
          where: { userId },
        }),
        this.prisma.candidateSkill.findMany({
          where: { userId, tenantId, isVerified: true },
          include: { skill: true },
        }),
        this.prisma.experience.findMany({
          where: { userId, tenantId },
          orderBy: { startDate: 'desc' },
        }),
        this.prisma.project.findMany({
          where: { userId, tenantId },
          orderBy: { displayOrder: 'asc' },
        }),
        this.prisma.education.findMany({
          where: { userId, tenantId },
          orderBy: { startYear: 'desc' },
        }),
        this.prisma.certification.findMany({
          where: { userId, tenantId },
          orderBy: { issueDate: 'desc' },
        }),
      ]);

    const ensuredProfile =
      profile ??
      (await this.prisma.candidateProfile.create({
        data: { userId, tenantId },
      }));

    return {
      userId,
      tenantId,
      candidateProfileId: ensuredProfile.id,
      fullName: user.name,
      email: user.email,
      phone: ensuredProfile.phone ?? null,
      location: ensuredProfile.location ?? null,
      linkedinUrl: ensuredProfile.linkedinUrl ?? null,
      githubUrl: ensuredProfile.githubUrl ?? null,
      portfolioUrl: ensuredProfile.portfolioUrl ?? null,
      headline: ensuredProfile.headline ?? null,
      professionalSummary: ensuredProfile.professionalSummary ?? null,
      skills: skills.map((s: any) => ({
        name: s.skill?.displayName ?? s.skill?.name ?? '',
        category: s.category,
        level: s.level,
        yearsExperience: s.yearsExperience ?? null,
        isVerified: Boolean(s.isVerified),
      })),
      experiences: experiences.map((e) => ({
        company: e.company,
        jobTitle: e.jobTitle,
        employmentType: e.employmentType,
        location: e.location ?? null,
        startDate: e.startDate,
        endDate: e.endDate ?? null,
        isCurrent: e.isCurrent,
        responsibilities: e.responsibilities ?? [],
        achievements: e.achievements ?? [],
        technologies: e.technologies ?? [],
      })),
      projects: projects.map((p) => ({
        name: p.name,
        description: p.description,
        role: p.role ?? null,
        technologies: p.technologies ?? [],
        achievements: p.achievements ?? [],
        githubUrl: p.githubUrl ?? null,
        liveUrl: p.liveUrl ?? null,
      })),
      educations: educations.map((e) => ({
        institution: e.institution,
        degree: e.degree,
        specialization: e.specialization ?? null,
        startYear: e.startYear,
        endYear: e.endYear ?? null,
        isCurrent: e.isCurrent,
        grade: e.grade ?? null,
      })),
      certifications: certifications.map((c) => ({
        name: c.name,
        issuingOrganization: c.issuingOrganization,
        issueDate: c.issueDate,
        credentialId: c.credentialId ?? null,
        credentialUrl: c.credentialUrl ?? null,
      })),
    };
  }

  private async loadJobContext(
    jobId: string,
    tenantId: string,
    userId: string
  ): Promise<JobContextSnapshot> {
    const job = await this.prisma.job.findFirst({
      where: {
        id: jobId,
        OR: [{ tenantId }, { isGlobal: true }],
      },
    });
    if (!job) {
      throw ApiError.notFound('Job not found in your workspace.', 'JOB_NOT_FOUND');
    }

    const analysis = await this.prisma.jobAnalysis.findFirst({
      where: { jobId: job.id, status: 'COMPLETED' },
      orderBy: { analyzedAt: 'desc' },
      include: { skills: true, requirements: true },
    });

    if (!analysis) {
      throw ApiError.badRequest(
        'Please run AI Job Analysis (Phase 4) on this job before generating a tailored resume.',
        undefined,
        'JOB_ANALYSIS_REQUIRED'
      );
    }

    const match = await this.prisma.jobMatch.findFirst({
      where: { jobId: job.id, tenantId, userId },
      include: { skills: true },
    });

    return {
      jobId: job.id,
      title: job.title,
      companyName: job.companyName,
      location: job.location ?? null,
      analysisId: analysis.id,
      summary: analysis.summary ?? null,
      responsibilities: analysis.responsibilities ?? [],
      qualifications: analysis.qualifications ?? [],
      preferredQualifications: analysis.preferredQualifications ?? [],
      requiredSkills: (analysis.skills ?? []).map((s: any) => ({
        skillName: s.skillName,
        normalizedSkillName: s.normalizedSkillName,
        category: s.category,
        requirementType: s.requirementType,
        importance: s.importance,
      })),
      matchId: match?.id ?? null,
      overallScore: match?.overallScore ?? null,
      matchedSkills: (match?.skills ?? [])
        .filter((s: any) => s.status === 'MATCHED')
        .map((s: any) => s.jobSkillName),
      missingSkills: (match?.skills ?? [])
        .filter((s: any) => s.status === 'MISSING')
        .map((s: any) => s.jobSkillName),
    };
  }

  private sanitizeExport(exp: any) {
    // Never expose internal private storage keys or absolute server paths to the client
    return {
      id: exp.id,
      generatedResumeId: exp.generatedResumeId,
      fileFormat: exp.fileFormat,
      fileSize: exp.fileSize,
      createdAt: exp.createdAt,
    };
  }

  private sanitizeGeneratedResume(row: any) {
    return {
      ...row,
      exports: Array.isArray(row.exports) ? row.exports.map((e: any) => this.sanitizeExport(e)) : [],
    };
  }

  async listTemplates() {
    return this.repo.ensureDefaultTemplates();
  }

  async generate(
    userId: string,
    tenantId: string,
    input: { jobId: string; templateKey: ResumeTemplateKey; title?: string }
  ) {
    const [candidate, jobContext, template] = await Promise.all([
      this.loadVerifiedCandidate(userId, tenantId),
      this.loadJobContext(input.jobId, tenantId, userId),
      this.repo.findTemplateByKey(input.templateKey),
    ]);

    if (!template) {
      throw ApiError.notFound('Selected resume template not found.', 'TEMPLATE_NOT_FOUND');
    }

    let aiResult: ResumeGeneratorAiResult;
    try {
      aiResult = await this.aiClient.generateResumeContent(candidate, jobContext);
    } catch (err: any) {
      await this.tracer.recordResumeGenerationRun({
        modelName: getEnv().GEMINI_MODEL,
        processingMs: 0,
        status: 'failure',
        retryCount: 0,
        errorCode: err?.code ?? 'AI_ERROR',
        userId,
        tenantId,
        jobId: input.jobId,
      });
      throw err;
    }

    const validated = validateAndAssembleResumeContent(candidate, jobContext, aiResult.content);
    const verifiedSkillNames = candidate.skills.filter((s) => s.isVerified).map((s) => s.name);
    const atsReport = evaluateAtsOptimization(
      validated.content,
      jobContext,
      verifiedSkillNames,
      template.templateKey as ResumeTemplateKey
    );

    const langsmithRunId = await this.tracer.recordResumeGenerationRun({
      modelName: aiResult.modelName,
      processingMs: aiResult.processingMs,
      status: 'success',
      promptTokens: aiResult.promptTokens,
      completionTokens: aiResult.completionTokens,
      totalTokens: aiResult.totalTokens,
      retryCount: aiResult.retryCount,
      validationWarningCount: validated.warnings.length,
      userId,
      tenantId,
      jobId: input.jobId,
    });

    const title = input.title?.trim() || `${jobContext.title} — ${jobContext.companyName}`;

    const created = await this.repo.createGeneratedResume({
      userId,
      tenantId,
      candidateProfileId: candidate.candidateProfileId,
      jobId: jobContext.jobId,
      matchId: jobContext.matchId,
      title,
      templateId: template.id,
      status: 'GENERATED',
      content: validated.content,
      atsReport,
      validationWarnings: validated.warnings,
      generationModel: aiResult.modelName,
      promptTokens: aiResult.promptTokens,
      completionTokens: aiResult.completionTokens,
      totalTokens: aiResult.totalTokens,
      processingMs: aiResult.processingMs,
      langsmithRunId,
    });

    return this.sanitizeGeneratedResume(created);
  }

  async list(userId: string, tenantId: string, filters?: { jobId?: string; search?: string }) {
    const rows = await this.repo.listByUser(tenantId, userId, filters);
    return rows.map((r) => this.sanitizeGeneratedResume(r));
  }

  async getById(id: string, userId: string, tenantId: string) {
    const row = await this.repo.findOwnedById(id, tenantId, userId);
    if (!row) {
      throw ApiError.notFound('Generated resume not found.', 'GENERATED_RESUME_NOT_FOUND');
    }
    return this.sanitizeGeneratedResume(row);
  }

  async update(
    id: string,
    userId: string,
    tenantId: string,
    input: {
      title?: string;
      templateKey?: ResumeTemplateKey;
      templateId?: string;
      content?: ResumeContent;
      note?: string;
    }
  ) {
    const existing = await this.repo.findOwnedById(id, tenantId, userId);
    if (!existing) {
      throw ApiError.notFound('Generated resume not found.', 'GENERATED_RESUME_NOT_FOUND');
    }

    let nextTemplate = existing.template;
    if (input.templateKey) {
      const found = await this.repo.findTemplateByKey(input.templateKey);
      if (!found) throw ApiError.notFound('Template not found.', 'TEMPLATE_NOT_FOUND');
      nextTemplate = found;
    } else if (input.templateId) {
      const found = await this.repo.findTemplateById(input.templateId);
      if (!found) throw ApiError.notFound('Template not found.', 'TEMPLATE_NOT_FOUND');
      nextTemplate = found;
    }

    const nextContent = input.content
      ? (resumeContentSchema.parse(input.content) as ResumeContent)
      : (existing.content as unknown as ResumeContent);

    // Recompute deterministic ATS report when content or template changes
    const [candidate, jobContext] = await Promise.all([
      this.loadVerifiedCandidate(userId, tenantId),
      this.loadJobContext(existing.jobId, tenantId, userId),
    ]);
    const verifiedSkillNames = candidate.skills.filter((s) => s.isVerified).map((s) => s.name);
    const atsReport = evaluateAtsOptimization(
      nextContent,
      jobContext,
      verifiedSkillNames,
      nextTemplate.templateKey as ResumeTemplateKey
    );

    const nextVersion = input.content ? existing.currentVersion + 1 : undefined;

    const updated = await this.repo.updateGeneratedResume(existing.id, {
      title: input.title,
      templateId: nextTemplate.id,
      content: input.content ? nextContent : undefined,
      atsReport,
      currentVersion: nextVersion,
      historyNote: input.note ?? 'Edited resume content in Resume Editor',
      generationModel: 'user-edit',
    });

    return this.sanitizeGeneratedResume(updated);
  }

  async getHistory(id: string, userId: string, tenantId: string) {
    const existing = await this.repo.findOwnedById(id, tenantId, userId);
    if (!existing) {
      throw ApiError.notFound('Generated resume not found.', 'GENERATED_RESUME_NOT_FOUND');
    }
    return this.repo.listHistory(existing.id);
  }

  async getPreviewHtml(id: string, userId: string, tenantId: string, templateKey?: ResumeTemplateKey) {
    const existing = await this.repo.findOwnedById(id, tenantId, userId);
    if (!existing) {
      throw ApiError.notFound('Generated resume not found.', 'GENERATED_RESUME_NOT_FOUND');
    }
    const key = templateKey ?? (existing.template.templateKey as ResumeTemplateKey);
    return renderResumeHtml(existing.content as unknown as ResumeContent, key);
  }

  async exportPdf(id: string, userId: string, tenantId: string) {
    const existing = await this.repo.findOwnedById(id, tenantId, userId);
    if (!existing) {
      throw ApiError.notFound('Generated resume not found.', 'GENERATED_RESUME_NOT_FOUND');
    }

    const html = renderResumeHtml(
      existing.content as unknown as ResumeContent,
      existing.template.templateKey as ResumeTemplateKey
    );
    const pdfBuffer = await this.pdfRenderer.renderPdf(html);

    const stored = await this.storage.putObject({
      tenantId,
      extension: 'pdf',
      mimeType: 'application/pdf',
      buffer: pdfBuffer,
    });

    const exp = await this.repo.createExport({
      generatedResumeId: existing.id,
      storageProvider: stored.provider,
      filePath: stored.storageKey,
      fileFormat: 'PDF',
      fileSize: pdfBuffer.length,
      checksumSha256: stored.checksumSha256,
    });

    return this.sanitizeExport(exp);
  }

  async listExports(id: string, userId: string, tenantId: string) {
    const existing = await this.repo.findOwnedById(id, tenantId, userId);
    if (!existing) {
      throw ApiError.notFound('Generated resume not found.', 'GENERATED_RESUME_NOT_FOUND');
    }
    const rows = await this.repo.listExports(existing.id);
    return rows.map((e) => this.sanitizeExport(e));
  }

  async downloadExport(id: string, exportId: string, userId: string, tenantId: string) {
    const existing = await this.repo.findOwnedById(id, tenantId, userId);
    if (!existing) {
      throw ApiError.notFound('Generated resume not found.', 'GENERATED_RESUME_NOT_FOUND');
    }

    const exp = await this.repo.findExportById(exportId, existing.id);
    if (!exp) {
      throw ApiError.notFound('Resume PDF export not found.', 'RESUME_EXPORT_NOT_FOUND');
    }

    const buffer = await this.storage.getObject(exp.filePath);
    const safeTitle = existing.title
      .replace(/[^a-zA-Z0-9\-_ ]/g, '')
      .trim()
      .replace(/\s+/g, '_')
      .slice(0, 60) || 'JobPilot_Resume';

    return {
      buffer,
      fileName: `${safeTitle}.pdf`,
      mimeType: 'application/pdf',
    };
  }

  async remove(id: string, userId: string, tenantId: string) {
    const existing = await this.repo.findOwnedById(id, tenantId, userId);
    if (!existing) {
      throw ApiError.notFound('Generated resume not found.', 'GENERATED_RESUME_NOT_FOUND');
    }

    for (const exp of existing.exports ?? []) {
      try {
        await this.storage.deleteObject(exp.filePath);
      } catch {
        // Proceed with DB deletion even if object was already removed
      }
    }

    await this.repo.deleteGeneratedResume(existing.id);
  }
}
