import type { PrismaClient } from '@prisma/client';
import { ApiError } from '../../utils/apiError';
import { getEnv } from '../../config/env';
import { LangSmithTracingService } from '../../services/ai/langsmith.service';
import { GeminiEmbeddingProvider, type EmbeddingProvider } from './embeddingMatcher';
import { computeJobMatch } from './scoringEngine';
import { SKILL_TAXONOMY } from './skillNormalization';

export interface JobMatchingServiceDeps {
  embeddingProvider?: EmbeddingProvider;
  tracer?: LangSmithTracingService;
}

export class JobMatchingService {
  private readonly embeddingProvider: EmbeddingProvider;
  private readonly tracer: LangSmithTracingService;

  constructor(private readonly prisma: PrismaClient, deps?: JobMatchingServiceDeps) {
    this.embeddingProvider = deps?.embeddingProvider ?? new GeminiEmbeddingProvider();
    this.tracer = deps?.tracer ?? new LangSmithTracingService(prisma);
    if (!deps?.tracer) {
      this.tracer.attachPrisma(prisma);
    }
  }

  async syncTaxonomy() {
    for (const entry of SKILL_TAXONOMY) {
      await this.prisma.skillTaxonomy.upsert({
        where: { canonicalName: entry.canonicalName },
        create: {
          canonicalName: entry.canonicalName,
          displayName: entry.displayName,
          category: entry.category,
          synonyms: entry.synonyms,
          relatedSkills: entry.relatedSkills,
          neverConfuseWith: entry.neverConfuseWith,
        },
        update: {
          displayName: entry.displayName,
          category: entry.category,
          synonyms: entry.synonyms,
          relatedSkills: entry.relatedSkills,
          neverConfuseWith: entry.neverConfuseWith,
        },
      });
    }
  }

  async getTaxonomy() {
    return SKILL_TAXONOMY;
  }

  private async loadVerifiedCandidateData(userId: string, tenantId: string) {
    const [candidateSkills, educations, experiences, projects, certifications] =
      await Promise.all([
        this.prisma.candidateSkill.findMany({
          where: { userId, tenantId, isVerified: true },
          include: { skill: { select: { displayName: true } } },
        }),
        this.prisma.education.findMany({
          where: { userId, tenantId },
          select: { degree: true, specialization: true, isCurrent: true },
        }),
        this.prisma.experience.findMany({
          where: { userId, tenantId },
          select: {
            jobTitle: true,
            employmentType: true,
            startDate: true,
            endDate: true,
            isCurrent: true,
            technologies: true,
            responsibilities: true,
          },
        }),
        this.prisma.project.findMany({
          where: { userId, tenantId },
          select: { name: true, description: true, technologies: true },
        }),
        this.prisma.certification.findMany({
          where: { userId, tenantId },
          select: { name: true, issuingOrganization: true },
        }),
      ]);

    return {
      skills: candidateSkills.map((cs) => ({
        name: cs.skill.displayName,
        category: cs.category,
        level: cs.level,
        yearsExperience: cs.yearsExperience,
        isVerified: cs.isVerified,
      })),
      educations,
      experiences,
      projects,
      certifications,
    };
  }

  async matchJob(jobId: string, userId: string, tenantId: string) {
    const job = await this.prisma.job.findFirst({
      where: {
        id: jobId,
        OR: [{ tenantId }, { isGlobal: true }],
      },
      select: {
        id: true,
        title: true,
        companyName: true,
        location: true,
        remoteType: true,
        employmentType: true,
        jobUrl: true,
      },
    });
    if (!job) {
      throw ApiError.notFound('Job not found.');
    }

    const analysis = await this.prisma.jobAnalysis.findFirst({
      where: { jobId: job.id, status: 'COMPLETED' },
      orderBy: [{ analyzedAt: 'desc' }, { createdAt: 'desc' }],
      include: {
        skills: true,
        requirements: true,
      },
    });

    if (!analysis) {
      throw ApiError.badRequest(
        'Analyze this job description with AI (Phase 4) before running skill matching.',
        undefined,
        'JOB_ANALYSIS_REQUIRED'
      );
    }

    const candidate = await this.loadVerifiedCandidateData(userId, tenantId);
    const matchStartedAt = Date.now();
    let result: Awaited<ReturnType<typeof computeJobMatch>>;
    try {
      result = await computeJobMatch(candidate, analysis, this.embeddingProvider);
      await this.tracer.recordSkillMatchingRun({
        modelName: result.usedEmbeddings ? getEnv().GEMINI_EMBEDDING_MODEL : 'taxonomy-v1',
        processingMs: Date.now() - matchStartedAt,
        status: 'success',
        usedEmbeddings: result.usedEmbeddings,
        overallScore: result.overallScore,
        matchedCount: result.skills.filter((s) => s.status === 'MATCHED').length,
        partialCount: result.skills.filter((s) => s.status === 'PARTIAL').length,
        missingCount: result.skills.filter((s) => s.status === 'MISSING').length,
        userId,
        tenantId,
        jobId: job.id,
      });
    } catch (err: any) {
      await this.tracer.recordSkillMatchingRun({
        modelName: 'taxonomy-v1',
        processingMs: Date.now() - matchStartedAt,
        status: 'failure',
        usedEmbeddings: false,
        errorCode: err?.code ?? 'SKILL_MATCH_FAILED',
        userId,
        tenantId,
        jobId: job.id,
      });
      throw err;
    }

    const saved = await this.prisma.$transaction(async (tx) => {
      const match = await tx.jobMatch.upsert({
        where: { userId_tenantId_jobId: { userId, tenantId, jobId: job.id } },
        create: {
          userId,
          tenantId,
          jobId: job.id,
          analysisId: analysis.id,
          overallScore: result.overallScore,
          mandatorySkillsScore: result.mandatorySkillsScore,
          preferredSkillsScore: result.preferredSkillsScore,
          softSkillsScore: result.softSkillsScore,
          experienceScore: result.experienceScore,
          educationScore: result.educationScore,
          projectRelevanceScore: result.projectRelevanceScore,
          certificationBonus: result.certificationBonus,
          dataCoveragePercent: result.dataCoveragePercent,
          confidenceLevel: result.confidenceLevel,
          strengths: result.strengths,
          recommendations: result.recommendations,
          explanation: result.explanation,
          scoreBreakdown: result.scoreBreakdown as any,
          usedEmbeddings: result.usedEmbeddings,
          matchedAt: new Date(),
        },
        update: {
          analysisId: analysis.id,
          overallScore: result.overallScore,
          mandatorySkillsScore: result.mandatorySkillsScore,
          preferredSkillsScore: result.preferredSkillsScore,
          softSkillsScore: result.softSkillsScore,
          experienceScore: result.experienceScore,
          educationScore: result.educationScore,
          projectRelevanceScore: result.projectRelevanceScore,
          certificationBonus: result.certificationBonus,
          dataCoveragePercent: result.dataCoveragePercent,
          confidenceLevel: result.confidenceLevel,
          strengths: result.strengths,
          recommendations: result.recommendations,
          explanation: result.explanation,
          scoreBreakdown: result.scoreBreakdown as any,
          usedEmbeddings: result.usedEmbeddings,
          matchedAt: new Date(),
        },
      });

      await tx.jobMatchSkill.deleteMany({ where: { matchId: match.id } });
      if (result.skills.length > 0) {
        await tx.jobMatchSkill.createMany({
          data: result.skills.map((s) => ({
            matchId: match.id,
            ...s,
          })),
        });
      }

      return tx.jobMatch.findUnique({
        where: { id: match.id },
        include: {
          skills: { orderBy: [{ status: 'asc' }, { requirementType: 'asc' }] },
          job: {
            select: {
              id: true,
              title: true,
              companyName: true,
              location: true,
              remoteType: true,
              employmentType: true,
              jobUrl: true,
            },
          },
        },
      });
    });

    return saved;
  }

  async matchAllAnalyzed(userId: string, tenantId: string) {
    const jobs = await this.prisma.job.findMany({
      where: { tenantId, status: 'ACTIVE' },
      select: { id: true },
    });

    const matches = [];
    let skipped = 0;

    for (const j of jobs) {
      const hasAnalysis = await this.prisma.jobAnalysis.findFirst({
        where: { jobId: j.id, status: 'COMPLETED' },
        select: { id: true },
      });
      if (!hasAnalysis) {
        skipped += 1;
        continue;
      }
      const m = await this.matchJob(j.id, userId, tenantId);
      if (m) matches.push(m);
    }

    return { matchedCount: matches.length, skippedWithoutAnalysis: skipped, matches };
  }

  async getMatchForJob(jobId: string, userId: string, tenantId: string) {
    const job = await this.prisma.job.findFirst({
      where: {
        id: jobId,
        OR: [{ tenantId }, { isGlobal: true }],
      },
      select: { id: true, title: true, companyName: true },
    });
    if (!job) {
      throw ApiError.notFound('Job not found.');
    }

    const match = await this.prisma.jobMatch.findUnique({
      where: { userId_tenantId_jobId: { userId, tenantId, jobId: job.id } },
      include: {
        skills: { orderBy: [{ status: 'asc' }, { requirementType: 'asc' }] },
        job: {
          select: {
            id: true,
            title: true,
            companyName: true,
            location: true,
            remoteType: true,
            employmentType: true,
            jobUrl: true,
          },
        },
      },
    });

    return { job, match };
  }

  async listMatches(
    userId: string,
    tenantId: string,
    filters?: { minScore?: number; confidence?: string; search?: string }
  ) {
    const rows = await this.prisma.jobMatch.findMany({
      where: { userId, tenantId },
      include: {
        skills: { orderBy: [{ status: 'asc' }, { requirementType: 'asc' }] },
        job: {
          select: {
            id: true,
            title: true,
            companyName: true,
            location: true,
            remoteType: true,
            employmentType: true,
            jobUrl: true,
          },
        },
      },
      orderBy: [{ overallScore: 'desc' }, { matchedAt: 'desc' }],
    });

    const filtered = rows.filter((r) => {
      if (filters?.minScore !== undefined && r.overallScore < filters.minScore) return false;
      if (filters?.confidence && r.confidenceLevel !== filters.confidence) return false;
      if (filters?.search) {
        const q = filters.search.toLowerCase();
        if (
          !r.job.title.toLowerCase().includes(q) &&
          !r.job.companyName.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });

    const total = rows.length;
    const avg =
      total > 0
        ? Math.round((rows.reduce((sum, r) => sum + r.overallScore, 0) / total) * 10) / 10
        : null;

    return {
      matches: filtered,
      summary: {
        totalMatched: total,
        averageScore: avg,
        highMatches: rows.filter((r) => r.overallScore >= 75).length,
        mediumMatches: rows.filter((r) => r.overallScore >= 50 && r.overallScore < 75).length,
        lowMatches: rows.filter((r) => r.overallScore < 50).length,
      },
    };
  }

  async getMatchById(matchId: string, userId: string, tenantId: string) {
    const match = await this.prisma.jobMatch.findFirst({
      where: { id: matchId, userId, tenantId },
      include: {
        skills: { orderBy: [{ status: 'asc' }, { requirementType: 'asc' }] },
        job: {
          select: {
            id: true,
            title: true,
            companyName: true,
            location: true,
            remoteType: true,
            employmentType: true,
            jobUrl: true,
          },
        },
      },
    });
    if (!match) {
      throw ApiError.notFound('Match report not found.');
    }
    return match;
  }
}
