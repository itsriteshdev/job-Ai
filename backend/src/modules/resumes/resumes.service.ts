import type { PrismaClient, ResumeExtractionStatus, SkillCategory } from '@prisma/client';
import { getEnv } from '../../config/env';
import { logger } from '../../config/logger';
import { ApiError } from '../../utils/apiError';
import {
  type PrivateStorageService,
  createStorageService,
} from '../../services/storage/privateStorage.service';
import {
  OcrRequiredError,
  extractResumeText,
  validateResumeFile,
} from '../../services/resumeParser/resumeParser.service';
import {
  GeminiExtractionService,
  GeminiExtractionValidationError,
  type ResumeAiExtractor,
} from '../../services/ai/geminiExtraction.service';
import { LangSmithTracingService } from '../../services/ai/langsmith.service';
import { normalizeSkillName } from '../skills/skills.service';
import type { ConfirmExtractionInput } from './resumes.schema';

const VALID_SKILL_CATEGORIES = new Set<SkillCategory>([
  'TECHNICAL',
  'PROGRAMMING_LANGUAGE',
  'FRAMEWORK',
  'DATABASE',
  'TOOL',
  'SOFT_SKILL',
]);

function mapSafeResume(resume: any) {
  // Explicitly omit internal storageKey and storage credentials
  return {
    id: resume.id,
    title: resume.title,
    originalFileName: resume.originalFileName,
    fileType: resume.fileType,
    mimeType: resume.mimeType,
    fileSizeBytes: resume.fileSizeBytes,
    isPrimary: resume.isPrimary,
    versionCount: Array.isArray(resume.versions) ? resume.versions.length : resume._count?.versions ?? 1,
    latestVersion: Array.isArray(resume.versions) && resume.versions.length > 0
      ? {
          id: resume.versions[0].id,
          versionNumber: resume.versions[0].versionNumber,
          originalFileName: resume.versions[0].originalFileName,
          fileSizeBytes: resume.versions[0].fileSizeBytes,
          createdAt: resume.versions[0].createdAt,
        }
      : undefined,
    extraction: resume.extraction
      ? {
          id: resume.extraction.id,
          status: resume.extraction.status as ResumeExtractionStatus,
          rawTextLength: resume.extraction.rawTextLength,
          errorMessage: resume.extraction.errorMessage,
          aiModel: resume.extraction.aiModel,
          processingMs: resume.extraction.processingMs,
          confirmedAt: resume.extraction.confirmedAt,
          updatedAt: resume.extraction.updatedAt,
        }
      : null,
    createdAt: resume.createdAt,
    updatedAt: resume.updatedAt,
  };
}

function parseFlexibleDate(value?: string | null): Date {
  if (!value || value.trim().length === 0) {
    return new Date();
  }
  const direct = new Date(value);
  if (!Number.isNaN(direct.getTime())) {
    return direct;
  }
  const yearMatch = value.match(/(19|20)\d{2}/);
  if (yearMatch) {
    return new Date(`${yearMatch[0]}-01-01`);
  }
  return new Date();
}

export interface ResumesServiceDeps {
  storage?: PrivateStorageService;
  aiExtractor?: ResumeAiExtractor;
  tracer?: LangSmithTracingService;
}

export class ResumesService {
  private readonly storage: PrivateStorageService;
  private readonly aiExtractor: ResumeAiExtractor;
  private readonly tracer: LangSmithTracingService;

  constructor(private readonly prisma: PrismaClient, deps?: ResumesServiceDeps) {
    this.storage = deps?.storage ?? createStorageService();
    this.aiExtractor = deps?.aiExtractor ?? new GeminiExtractionService();
    this.tracer = deps?.tracer ?? new LangSmithTracingService(prisma);
    if (!deps?.tracer) {
      this.tracer.attachPrisma(prisma);
    }
  }

  async upload(
    userId: string,
    tenantId: string,
    file: Express.Multer.File,
    titleInput?: string
  ) {
    const env = getEnv();
    const validated = validateResumeFile(
      {
        originalname: file.originalname,
        mimetype: file.mimetype,
        size: file.size,
        buffer: file.buffer,
      },
      env.MAX_RESUME_FILE_SIZE_BYTES
    );

    const safeOriginalName = file.originalname
      .replace(/[^\w.\s-]/g, '_')
      .trim()
      .slice(0, 200) || `resume.${validated.extension}`;
    const title = (titleInput?.trim() || safeOriginalName.replace(/\.(pdf|docx)$/i, '')).slice(0, 160);

    const stored = await this.storage.putObject({
      tenantId,
      extension: validated.extension,
      mimeType: validated.normalizedMimeType,
      buffer: file.buffer,
    });

    const existingCount = await this.prisma.resume.count({ where: { userId, tenantId } });

    const created = await this.prisma.$transaction(async (tx) => {
      const resume = await tx.resume.create({
        data: {
          userId,
          tenantId,
          title,
          originalFileName: safeOriginalName,
          fileType: validated.fileType,
          mimeType: validated.normalizedMimeType,
          fileSizeBytes: file.size,
          isPrimary: existingCount === 0,
          storageProvider: stored.provider,
          storageKey: stored.storageKey,
          checksumSha256: stored.checksumSha256,
        },
      });

      const version = await tx.resumeVersion.create({
        data: {
          resumeId: resume.id,
          versionNumber: 1,
          originalFileName: safeOriginalName,
          fileType: validated.fileType,
          mimeType: validated.normalizedMimeType,
          fileSizeBytes: file.size,
          storageKey: stored.storageKey,
          checksumSha256: stored.checksumSha256,
        },
      });

      const extraction = await tx.resumeExtraction.create({
        data: {
          resumeId: resume.id,
          resumeVersionId: version.id,
          userId,
          tenantId,
          status: 'PENDING',
        },
      });

      return { ...resume, versions: [version], extraction };
    });

    return mapSafeResume(created);
  }

  async list(userId: string, tenantId: string) {
    const resumes = await this.prisma.resume.findMany({
      where: { userId, tenantId },
      include: {
        versions: { orderBy: { versionNumber: 'desc' } },
        extraction: true,
      },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
    });
    return resumes.map(mapSafeResume);
  }

  async getById(id: string, userId: string, tenantId: string) {
    const resume = await this.prisma.resume.findFirst({
      where: { id, userId, tenantId },
      include: {
        versions: { orderBy: { versionNumber: 'desc' } },
        extraction: true,
      },
    });
    if (!resume) {
      throw ApiError.notFound('Resume not found.');
    }
    return mapSafeResume(resume);
  }

  async getDownloadStream(id: string, userId: string, tenantId: string) {
    const resume = await this.prisma.resume.findFirst({
      where: { id, userId, tenantId },
      select: {
        id: true,
        originalFileName: true,
        mimeType: true,
        storageKey: true,
      },
    });
    if (!resume) {
      throw ApiError.notFound('Resume not found.');
    }

    const buffer = await this.storage.getObject(resume.storageKey);
    return {
      buffer,
      fileName: resume.originalFileName,
      mimeType: resume.mimeType,
    };
  }

  async setPrimary(id: string, userId: string, tenantId: string) {
    const existing = await this.prisma.resume.findFirst({
      where: { id, userId, tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw ApiError.notFound('Resume not found.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.resume.updateMany({
        where: { userId, tenantId, isPrimary: true },
        data: { isPrimary: false },
      });

      return tx.resume.update({
        where: { id },
        data: { isPrimary: true },
        include: {
          versions: { orderBy: { versionNumber: 'desc' } },
          extraction: true,
        },
      });
    });

    return mapSafeResume(updated);
  }

  async remove(id: string, userId: string, tenantId: string) {
    const resume = await this.prisma.resume.findFirst({
      where: { id, userId, tenantId },
      include: { versions: { select: { storageKey: true } } },
    });
    if (!resume) {
      throw ApiError.notFound('Resume not found.');
    }

    const keysToDelete = new Set<string>([
      resume.storageKey,
      ...resume.versions.map((v) => v.storageKey),
    ]);

    await this.prisma.resume.delete({ where: { id } });

    // Best-effort deletion from private storage
    for (const key of keysToDelete) {
      try {
        await this.storage.deleteObject(key);
      } catch {
        logger.warn('Failed to delete stored resume object after DB delete', {
          resumeId: id,
        });
      }
    }

    // Promote another resume to primary if the deleted one was primary
    if (resume.isPrimary) {
      const next = await this.prisma.resume.findFirst({
        where: { userId, tenantId },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      });
      if (next) {
        await this.prisma.resume.update({
          where: { id: next.id },
          data: { isPrimary: true },
        });
      }
    }
  }

  async extract(id: string, userId: string, tenantId: string) {
    const resume = await this.prisma.resume.findFirst({
      where: { id, userId, tenantId },
      include: {
        versions: { orderBy: { versionNumber: 'desc' }, take: 1 },
      },
    });
    if (!resume) {
      throw ApiError.notFound('Resume not found.');
    }

    const startedAt = Date.now();
    const versionId = resume.versions[0]?.id ?? null;

    await this.prisma.resumeExtraction.upsert({
      where: { resumeId: resume.id },
      create: {
        resumeId: resume.id,
        resumeVersionId: versionId,
        userId,
        tenantId,
        status: 'PROCESSING',
        errorMessage: null,
      },
      update: {
        status: 'PROCESSING',
        errorMessage: null,
        resumeVersionId: versionId,
      },
    });

    let rawTextLength = 0;
    try {
      const buffer = await this.storage.getObject(resume.storageKey);
      const parsed = await extractResumeText(buffer, resume.fileType);
      rawTextLength = parsed.characterCount;

      const aiResult = await this.aiExtractor.extractStructuredResume(parsed.text);

      const langsmithRunId = await this.tracer.recordExtractionRun({
        workflowName: 'resume_structured_extraction',
        modelName: aiResult.modelName,
        processingMs: aiResult.processingMs,
        status: 'success',
        promptTokens: aiResult.promptTokens,
        completionTokens: aiResult.completionTokens,
        totalTokens: aiResult.totalTokens,
        userId,
        tenantId,
        fileType: resume.fileType,
        rawTextLength,
      });

      const saved = await this.prisma.resumeExtraction.update({
        where: { resumeId: resume.id },
        data: {
          status: 'COMPLETED',
          rawTextLength,
          extractedData: aiResult.data as any,
          aiModel: aiResult.modelName,
          processingMs: aiResult.processingMs,
          promptTokens: aiResult.promptTokens,
          completionTokens: aiResult.completionTokens,
          totalTokens: aiResult.totalTokens,
          langsmithRunId,
          errorMessage: null,
        },
      });

      return saved;
    } catch (err) {
      const processingMs = Date.now() - startedAt;

      if (err instanceof OcrRequiredError) {
        const langsmithRunId = await this.tracer.recordExtractionRun({
          workflowName: 'resume_structured_extraction',
          modelName: getEnv().GEMINI_MODEL,
          processingMs,
          status: 'ocr_required',
          errorCode: 'OCR_REQUIRED',
          userId,
          tenantId,
          fileType: resume.fileType,
          rawTextLength,
        });

        await this.prisma.resumeExtraction.update({
          where: { resumeId: resume.id },
          data: {
            status: 'OCR_REQUIRED',
            rawTextLength,
            errorMessage: err.message,
            processingMs,
            langsmithRunId,
          },
        });

        throw new ApiError(422, 'OCR_REQUIRED', err.message);
      }

      if (err instanceof GeminiExtractionValidationError) {
        const langsmithRunId = await this.tracer.recordExtractionRun({
          workflowName: 'resume_structured_extraction',
          modelName: getEnv().GEMINI_MODEL,
          processingMs,
          status: 'validation_failed',
          validationFailureCount: err.fields.length,
          validationFields: err.fields.slice(0, 10),
          errorCode: 'AI_VALIDATION_FAILED',
          userId,
          tenantId,
          fileType: resume.fileType,
          rawTextLength,
        });

        await this.prisma.resumeExtraction.update({
          where: { resumeId: resume.id },
          data: {
            status: 'FAILED',
            rawTextLength,
            errorMessage:
              'Structured extraction could not validate the AI response. Please retry.',
            processingMs,
            langsmithRunId,
          },
        });

        throw new ApiError(
          502,
          'AI_VALIDATION_FAILED',
          'Structured extraction returned an unexpected format. Please retry.'
        );
      }

      const errorMessage =
        err instanceof ApiError
          ? err.message
          : 'Failed to process resume extraction. Please try again.';
      const errorCode = err instanceof ApiError ? err.code : 'EXTRACTION_FAILED';

      const langsmithRunId = await this.tracer.recordExtractionRun({
        workflowName: 'resume_structured_extraction',
        modelName: getEnv().GEMINI_MODEL,
        processingMs,
        status: 'failure',
        errorCode,
        userId,
        tenantId,
        fileType: resume.fileType,
        rawTextLength,
      });

      await this.prisma.resumeExtraction.update({
        where: { resumeId: resume.id },
        data: {
          status: 'FAILED',
          rawTextLength,
          errorMessage,
          processingMs,
          langsmithRunId,
        },
      });

      throw err instanceof ApiError
        ? err
        : ApiError.internal('Failed to extract resume information.');
    }
  }

  async getExtraction(id: string, userId: string, tenantId: string) {
    const resume = await this.prisma.resume.findFirst({
      where: { id, userId, tenantId },
      select: { id: true, title: true, originalFileName: true, fileType: true },
    });
    if (!resume) {
      throw ApiError.notFound('Resume not found.');
    }

    const extraction = await this.prisma.resumeExtraction.findUnique({
      where: { resumeId: resume.id },
    });

    if (!extraction) {
      throw ApiError.notFound('No extraction record found for this resume.');
    }

    return {
      resume,
      extraction,
    };
  }

  async confirmExtraction(
    id: string,
    userId: string,
    tenantId: string,
    input: ConfirmExtractionInput
  ) {
    const resume = await this.prisma.resume.findFirst({
      where: { id, userId, tenantId },
      include: { extraction: true },
    });
    if (!resume) {
      throw ApiError.notFound('Resume not found.');
    }
    if (!resume.extraction || !['COMPLETED', 'CONFIRMED'].includes(resume.extraction.status)) {
      throw ApiError.badRequest(
        'Run AI extraction on this resume before confirming extracted data.',
        undefined,
        'EXTRACTION_NOT_READY'
      );
    }

    const counts = {
      profileUpdated: false,
      skillsSaved: 0,
      educationAdded: 0,
      experienceAdded: 0,
      projectsAdded: 0,
      certificationsAdded: 0,
    };

    await this.prisma.$transaction(async (tx) => {
      // 1. Personal info & summary -> CandidateProfile + synced UserProfile
      if (input.personalInfo || input.professionalSummary) {
        if (input.personalInfo?.fullName) {
          await tx.user.update({
            where: { id: userId },
            data: { name: input.personalInfo.fullName },
          });
        }

        const existingCandidate = await tx.candidateProfile.findUnique({
          where: { userId },
        });

        await tx.candidateProfile.upsert({
          where: { userId },
          create: {
            userId,
            tenantId,
            phone: input.personalInfo?.phone ?? existingCandidate?.phone ?? null,
            location: input.personalInfo?.location ?? existingCandidate?.location ?? null,
            linkedinUrl: input.personalInfo?.linkedinUrl ?? existingCandidate?.linkedinUrl ?? null,
            githubUrl: input.personalInfo?.githubUrl ?? existingCandidate?.githubUrl ?? null,
            portfolioUrl:
              input.personalInfo?.portfolioUrl ?? existingCandidate?.portfolioUrl ?? null,
            headline: input.personalInfo?.headline ?? existingCandidate?.headline ?? null,
            professionalSummary:
              input.professionalSummary ?? existingCandidate?.professionalSummary ?? null,
          },
          update: {
            ...(input.personalInfo?.phone ? { phone: input.personalInfo.phone } : {}),
            ...(input.personalInfo?.location ? { location: input.personalInfo.location } : {}),
            ...(input.personalInfo?.linkedinUrl
              ? { linkedinUrl: input.personalInfo.linkedinUrl }
              : {}),
            ...(input.personalInfo?.githubUrl ? { githubUrl: input.personalInfo.githubUrl } : {}),
            ...(input.personalInfo?.portfolioUrl
              ? { portfolioUrl: input.personalInfo.portfolioUrl }
              : {}),
            ...(input.personalInfo?.headline ? { headline: input.personalInfo.headline } : {}),
            ...(input.professionalSummary
              ? { professionalSummary: input.professionalSummary }
              : {}),
          },
        });

        await tx.userProfile.upsert({
          where: { userId },
          create: {
            userId,
            phone: input.personalInfo?.phone ?? null,
            location: input.personalInfo?.location ?? null,
            headline: input.personalInfo?.headline ?? null,
            bio: input.professionalSummary ?? null,
          },
          update: {
            ...(input.personalInfo?.phone ? { phone: input.personalInfo.phone } : {}),
            ...(input.personalInfo?.location ? { location: input.personalInfo.location } : {}),
            ...(input.personalInfo?.headline ? { headline: input.personalInfo.headline } : {}),
            ...(input.professionalSummary ? { bio: input.professionalSummary } : {}),
          },
        });

        counts.profileUpdated = true;
      }

      // 2. Skills (explicitly confirmed by user -> isVerified: true, deduplicated)
      for (const s of input.skills.filter((item) => item.include !== false)) {
        const normalized = normalizeSkillName(s.name);
        if (!normalized) continue;
        const category: SkillCategory = VALID_SKILL_CATEGORIES.has(s.category)
          ? s.category
          : 'TECHNICAL';

        const skill = await tx.skill.upsert({
          where: { name: normalized },
          create: {
            name: normalized,
            displayName: s.name.trim(),
            category,
          },
          update: {},
          select: { id: true },
        });

        const existingLink = await tx.candidateSkill.findUnique({
          where: { userId_tenantId_skillId: { userId, tenantId, skillId: skill.id } },
          select: { id: true },
        });

        if (!existingLink) {
          await tx.candidateSkill.create({
            data: {
              userId,
              tenantId,
              skillId: skill.id,
              category,
              level: s.level ?? 'INTERMEDIATE',
              yearsExperience: s.yearsExperience ?? null,
              isVerified: true,
            },
          });
          counts.skillsSaved += 1;
        }
      }

      // 3. Education
      for (const edu of input.education.filter((item) => item.include !== false)) {
        await tx.education.create({
          data: {
            userId,
            tenantId,
            institution: edu.institution,
            degree: edu.degree || 'Degree',
            specialization: edu.specialization ?? null,
            startYear: edu.startYear ?? new Date().getFullYear(),
            endYear: edu.isCurrent ? null : edu.endYear ?? null,
            isCurrent: edu.isCurrent ?? false,
            grade: edu.grade ?? null,
          },
        });
        counts.educationAdded += 1;
      }

      // 4. Experience
      for (const exp of input.experience.filter((item) => item.include !== false)) {
        await tx.experience.create({
          data: {
            userId,
            tenantId,
            company: exp.company,
            jobTitle: exp.jobTitle,
            employmentType: exp.employmentType ?? 'FULL_TIME',
            location: exp.location ?? null,
            startDate: parseFlexibleDate(exp.startDate),
            endDate: exp.isCurrent || !exp.endDate ? null : parseFlexibleDate(exp.endDate),
            isCurrent: exp.isCurrent ?? false,
            responsibilities: exp.responsibilities ?? [],
            achievements: exp.achievements ?? [],
            technologies: exp.technologies ?? [],
          },
        });
        counts.experienceAdded += 1;
      }

      // 5. Projects
      let projectCount = await tx.project.count({ where: { userId, tenantId } });
      for (const proj of input.projects.filter((item) => item.include !== false)) {
        await tx.project.create({
          data: {
            userId,
            tenantId,
            name: proj.name,
            description: proj.description,
            technologies: proj.technologies ?? [],
            githubUrl: proj.githubUrl ?? null,
            liveUrl: proj.liveUrl ?? null,
            role: proj.role ?? null,
            achievements: [],
            displayOrder: projectCount++,
          },
        });
        counts.projectsAdded += 1;
      }

      // 6. Certifications
      for (const cert of input.certifications.filter((item) => item.include !== false)) {
        await tx.certification.create({
          data: {
            userId,
            tenantId,
            name: cert.name,
            issuingOrganization: cert.issuingOrganization || 'Issuer',
            issueDate: parseFlexibleDate(cert.issueDate),
            credentialId: cert.credentialId ?? null,
            credentialUrl: cert.credentialUrl ?? null,
          },
        });
        counts.certificationsAdded += 1;
      }

      await tx.resumeExtraction.update({
        where: { resumeId: resume.id },
        data: {
          status: 'CONFIRMED',
          confirmedAt: new Date(),
        },
      });
    });

    return {
      message: 'Verified resume information saved to your candidate profile.',
      summary: counts,
    };
  }
}
