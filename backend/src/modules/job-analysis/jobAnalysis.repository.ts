import type {
  JobAnalysisStatus,
  JobRequirementType,
  JobSkillCategory,
  PrismaClient,
} from '@prisma/client';
import type { AiJobAnalysisOutput } from './jobAnalysis.schema';

export function normalizeAnalysisSkill(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function parseOptionalDate(raw: string | null): Date | null {
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

export class JobAnalysisRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findAuthorizedJob(jobId: string, tenantId: string) {
    return this.prisma.job.findFirst({
      where: {
        id: jobId,
        OR: [{ tenantId }, { isGlobal: true }],
      },
    });
  }

  async findByJobAndHash(jobId: string, descriptionHash: string) {
    return this.prisma.jobAnalysis.findUnique({
      where: { jobId_descriptionHash: { jobId, descriptionHash } },
      include: {
        skills: { orderBy: [{ requirementType: 'asc' }, { importance: 'asc' }, { skillName: 'asc' }] },
        requirements: { orderBy: [{ isMandatory: 'desc' }, { createdAt: 'asc' }] },
      },
    });
  }

  async findLatestSuccessful(jobId: string) {
    return this.prisma.jobAnalysis.findFirst({
      where: { jobId, status: 'COMPLETED' },
      orderBy: [{ analyzedAt: 'desc' }, { createdAt: 'desc' }],
      include: {
        skills: { orderBy: [{ requirementType: 'asc' }, { importance: 'asc' }, { skillName: 'asc' }] },
        requirements: { orderBy: [{ isMandatory: 'desc' }, { createdAt: 'asc' }] },
      },
    });
  }

  async findByIdAuthorized(analysisId: string, tenantId: string) {
    const analysis = await this.prisma.jobAnalysis.findUnique({
      where: { id: analysisId },
      include: {
        job: {
          select: {
            id: true,
            tenantId: true,
            isGlobal: true,
            title: true,
            companyName: true,
            location: true,
            remoteType: true,
            employmentType: true,
            jobUrl: true,
            sourceName: true,
            description: true,
          },
        },
        skills: { orderBy: [{ requirementType: 'asc' }, { importance: 'asc' }, { skillName: 'asc' }] },
        requirements: { orderBy: [{ isMandatory: 'desc' }, { createdAt: 'asc' }] },
      },
    });

    if (!analysis || (!analysis.job.isGlobal && analysis.job.tenantId !== tenantId)) {
      return null;
    }

    return analysis;
  }

  async listHistory(jobId: string) {
    return this.prisma.jobAnalysisHistory.findMany({
      where: { jobId },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: {
        analysis: {
          select: {
            id: true,
            modelName: true,
            analyzedAt: true,
            processingMs: true,
            totalTokens: true,
            errorMessage: true,
          },
        },
      },
    });
  }

  async createOrResetPending(params: {
    jobId: string;
    descriptionHash: string;
    modelName: string;
  }) {
    const analysis = await this.prisma.jobAnalysis.upsert({
      where: {
        jobId_descriptionHash: {
          jobId: params.jobId,
          descriptionHash: params.descriptionHash,
        },
      },
      create: {
        jobId: params.jobId,
        descriptionHash: params.descriptionHash,
        modelName: params.modelName,
        status: 'PENDING',
        errorMessage: null,
      },
      update: {
        status: 'PENDING',
        modelName: params.modelName,
        errorMessage: null,
      },
    });

    await this.prisma.jobAnalysisHistory.create({
      data: {
        jobId: params.jobId,
        analysisId: analysis.id,
        descriptionHash: params.descriptionHash,
        status: 'PENDING',
      },
    });

    return analysis;
  }

  async markStatus(
    analysisId: string,
    jobId: string,
    descriptionHash: string,
    status: JobAnalysisStatus,
    extra?: { errorMessage?: string | null; processingMs?: number; retryCount?: number; langsmithRunId?: string | null }
  ) {
    const updated = await this.prisma.jobAnalysis.update({
      where: { id: analysisId },
      data: {
        status,
        ...(extra?.errorMessage !== undefined ? { errorMessage: extra.errorMessage } : {}),
        ...(extra?.processingMs !== undefined ? { processingMs: extra.processingMs } : {}),
        ...(extra?.retryCount !== undefined ? { retryCount: extra.retryCount } : {}),
        ...(extra?.langsmithRunId !== undefined ? { langsmithRunId: extra.langsmithRunId } : {}),
      },
    });

    await this.prisma.jobAnalysisHistory.create({
      data: {
        jobId,
        analysisId,
        descriptionHash,
        status,
      },
    });

    return updated;
  }

  async saveCompletedAnalysis(params: {
    analysisId: string;
    job: {
      id: string;
      employmentType: any;
      remoteType: any;
      experienceMin: number | null;
      experienceMax: number | null;
      salaryMin: number | null;
      salaryMax: number | null;
      salaryCurrency: string | null;
    };
    descriptionHash: string;
    data: AiJobAnalysisOutput;
    modelName: string;
    processingMs: number;
    promptTokens: number | null;
    completionTokens: number | null;
    totalTokens: number | null;
    retryCount: number;
    langsmithRunId: string | null;
  }) {
    const { data, job } = params;

    // Deduplicate skills cleanly by (normalizedSkillName, category)
    const skillMap = new Map<
      string,
      {
        skillName: string;
        normalizedSkillName: string;
        category: JobSkillCategory;
        requirementType: 'MANDATORY' | 'PREFERRED';
        importance: 'HIGH' | 'MEDIUM' | 'LOW';
        evidence: string | null;
      }
    >();

    for (const s of data.technicalSkills) {
      const norm = normalizeAnalysisSkill(s.skillName);
      if (!norm) continue;
      const key = `${norm}:${s.category}`;
      if (!skillMap.has(key)) {
        skillMap.set(key, {
          skillName: s.skillName.trim().slice(0, 120),
          normalizedSkillName: norm.slice(0, 120),
          category: s.category as JobSkillCategory,
          requirementType: s.requirementType,
          importance: s.importance,
          evidence: s.evidence,
        });
      }
    }

    for (const s of data.softSkills) {
      const norm = normalizeAnalysisSkill(s.skillName);
      if (!norm) continue;
      const key = `${norm}:SOFT_SKILL`;
      if (!skillMap.has(key)) {
        skillMap.set(key, {
          skillName: s.skillName.trim().slice(0, 120),
          normalizedSkillName: norm.slice(0, 120),
          category: 'SOFT_SKILL',
          requirementType: s.requirementType,
          importance: s.importance,
          evidence: s.evidence,
        });
      }
    }

    const requirementRows: Array<{
      requirementType: JobRequirementType;
      description: string;
      isMandatory: boolean;
      evidence: string | null;
    }> = [];

    for (const q of data.qualifications) {
      requirementRows.push({
        requirementType: 'QUALIFICATION',
        description: q.description,
        isMandatory: q.isMandatory ?? true,
        evidence: q.evidence ?? null,
      });
    }
    for (const pq of data.preferredQualifications) {
      requirementRows.push({
        requirementType: 'PREFERRED_QUALIFICATION',
        description: pq.description,
        isMandatory: false,
        evidence: pq.evidence ?? null,
      });
    }
    if (data.education.requiredDegree || data.education.minimumEducation) {
      requirementRows.push({
        requirementType: 'EDUCATION',
        description:
          data.education.requiredDegree ?? data.education.minimumEducation ?? '',
        isMandatory: Boolean(data.education.requiredDegree),
        evidence: data.education.evidence ?? null,
      });
    }
    if (data.education.preferredDegree) {
      requirementRows.push({
        requirementType: 'EDUCATION',
        description: `Preferred: ${data.education.preferredDegree}`,
        isMandatory: false,
        evidence: data.education.evidence ?? null,
      });
    }
    for (const cert of data.education.certifications) {
      requirementRows.push({
        requirementType: 'CERTIFICATION',
        description: cert,
        isMandatory: false,
        evidence: data.education.evidence ?? null,
      });
    }
    if (data.experience.industryExperience) {
      requirementRows.push({
        requirementType: 'EXPERIENCE',
        description: data.experience.industryExperience,
        isMandatory: true,
        evidence: data.experience.evidence ?? null,
      });
    }
    if (data.experience.projectExperience) {
      requirementRows.push({
        requirementType: 'EXPERIENCE',
        description: data.experience.projectExperience,
        isMandatory: false,
        evidence: data.experience.evidence ?? null,
      });
    }
    for (const benefit of data.additionalInfo.benefits) {
      requirementRows.push({
        requirementType: 'BENEFIT',
        description: benefit,
        isMandatory: false,
        evidence: null,
      });
    }
    for (const extra of data.additionalInfo.additionalRequirements) {
      requirementRows.push({
        requirementType: 'ADDITIONAL',
        description: extra,
        isMandatory: false,
        evidence: null,
      });
    }

    const additionalSummary: string[] = [
      ...data.additionalInfo.additionalRequirements,
      ...(data.additionalInfo.travelRequirements
        ? [`Travel: ${data.additionalInfo.travelRequirements}`]
        : []),
      ...(data.additionalInfo.noticePeriod
        ? [`Notice period: ${data.additionalInfo.noticePeriod}`]
        : []),
      ...(data.education.otherEligibility ?? []),
    ];

    return this.prisma.$transaction(async (tx) => {
      await tx.jobSkillRequirement.deleteMany({ where: { analysisId: params.analysisId } });
      await tx.jobRequirement.deleteMany({ where: { analysisId: params.analysisId } });

      // Never overwrite verified source fields with guessed AI fields!
      const updated = await tx.jobAnalysis.update({
        where: { id: params.analysisId },
        data: {
          status: 'COMPLETED',
          modelName: params.modelName,
          jobCategory: data.basicInfo.jobCategory,
          department: data.basicInfo.department,
          employmentType: job.employmentType ?? data.basicInfo.employmentType,
          remoteType:
            job.remoteType && job.remoteType !== 'UNSPECIFIED'
              ? job.remoteType
              : data.basicInfo.remoteType,
          experienceMin: job.experienceMin ?? data.experience.experienceMin,
          experienceMax: job.experienceMax ?? data.experience.experienceMax,
          fresherEligible: data.experience.fresherEligible,
          minimumEducation:
            data.education.minimumEducation ?? data.education.requiredDegree,
          summary: data.summary,
          responsibilities: data.responsibilities,
          qualifications: data.qualifications.map((q) => q.description),
          preferredQualifications: data.preferredQualifications.map((pq) => pq.description),
          additionalRequirements: additionalSummary,
          salaryMin: job.salaryMin ?? data.additionalInfo.salaryMin,
          salaryMax: job.salaryMax ?? data.additionalInfo.salaryMax,
          salaryCurrency: job.salaryCurrency ?? data.additionalInfo.salaryCurrency,
          applicationDeadline: parseOptionalDate(data.additionalInfo.applicationDeadline),
          rawStructuredOutput: data as any,
          promptTokens: params.promptTokens,
          completionTokens: params.completionTokens,
          totalTokens: params.totalTokens,
          processingMs: params.processingMs,
          retryCount: params.retryCount,
          langsmithRunId: params.langsmithRunId,
          errorMessage: null,
          analyzedAt: new Date(),
        },
      });

      const skillsArray = Array.from(skillMap.values());
      if (skillsArray.length > 0) {
        await tx.jobSkillRequirement.createMany({
          data: skillsArray.map((s) => ({
            analysisId: params.analysisId,
            ...s,
          })),
        });
      }

      if (requirementRows.length > 0) {
        await tx.jobRequirement.createMany({
          data: requirementRows.map((r) => ({
            analysisId: params.analysisId,
            ...r,
          })),
        });
      }

      await tx.jobAnalysisHistory.create({
        data: {
          jobId: job.id,
          analysisId: params.analysisId,
          descriptionHash: params.descriptionHash,
          status: 'COMPLETED',
        },
      });

      const full = await tx.jobAnalysis.findUnique({
        where: { id: updated.id },
        include: {
          skills: { orderBy: [{ requirementType: 'asc' }, { importance: 'asc' }, { skillName: 'asc' }] },
          requirements: { orderBy: [{ isMandatory: 'desc' }, { createdAt: 'asc' }] },
        },
      });

      return full ?? updated;
    });
  }
}
