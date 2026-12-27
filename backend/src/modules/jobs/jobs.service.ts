import type { PrismaClient, RemoteType } from '@prisma/client';
import { ApiError } from '../../utils/apiError';
import {
  inspectSubmittedJobUrl,
  type UrlSubmissionResult,
} from '../../services/jobSources/urlSubmitter.service';
import type { NormalizedJobInput } from '../../services/jobSources/types';
import {
  canonicalizeJobUrl,
  isDuplicateCandidate,
  normalizeTextKey,
} from './jobDeduplication';
import type { ListJobsQuery, ManualJobInput, SubmitJobUrlInput } from './jobs.schema';

function matchesExperienceLevel(
  expMin: number | null,
  expMax: number | null,
  level: string
): boolean {
  const ref = expMin ?? expMax;
  if (ref === null) return false;
  if (level === 'entry') return ref <= 2;
  if (level === 'mid') return ref >= 2 && ref <= 5;
  if (level === 'senior') return ref >= 5 && ref <= 9;
  if (level === 'lead') return ref >= 8;
  return true;
}

export class JobsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly urlInspector: (url: string) => Promise<UrlSubmissionResult> = inspectSubmittedJobUrl
  ) {}

  async findExistingDuplicate(
    tenantId: string,
    candidate: {
      sourceName: string;
      sourceJobId: string | null;
      canonicalUrl: string | null;
      normalizedCompany: string;
      normalizedTitle: string;
      location: string | null;
    }
  ) {
    const existingList = await this.prisma.job.findMany({
      where: { tenantId },
      select: {
        id: true,
        sourceName: true,
        sourceJobId: true,
        canonicalUrl: true,
        normalizedCompany: true,
        normalizedTitle: true,
        location: true,
        title: true,
        companyName: true,
      },
    });

    return existingList.find((row) => isDuplicateCandidate(candidate, row)) ?? null;
  }

  async notifyMatchingAlerts(tenantId: string, job: {
    id: string;
    title: string;
    companyName: string;
    description: string;
    location: string | null;
    remoteType: RemoteType;
    employmentType: string | null;
    experienceMin: number | null;
    experienceMax: number | null;
  }): Promise<number> {
    const alerts = await this.prisma.jobAlert.findMany({
      where: { tenantId, isActive: true },
    });

    let matched = 0;
    const haystack = `${job.title} ${job.companyName} ${job.description}`.toLowerCase();

    for (const alert of alerts) {
      const keywordOk =
        alert.keywords.length === 0 ||
        alert.keywords.some((kw) => haystack.includes(kw.toLowerCase()));
      const locationOk =
        alert.locations.length === 0 ||
        (job.location &&
          alert.locations.some((loc) =>
            job.location!.toLowerCase().includes(loc.toLowerCase())
          ));
      const employmentOk =
        alert.employmentTypes.length === 0 ||
        (job.employmentType && alert.employmentTypes.includes(job.employmentType as any));
      const remoteOk =
        !alert.remotePreference ||
        alert.remotePreference === 'UNSPECIFIED' ||
        job.remoteType === alert.remotePreference;
      const expOk =
        !alert.experienceLevel ||
        matchesExperienceLevel(job.experienceMin, job.experienceMax, alert.experienceLevel);

      if (keywordOk && locationOk && employmentOk && remoteOk && expOk) {
        const existing = await this.prisma.jobNotification.findUnique({
          where: {
            userId_tenantId_jobId: {
              userId: alert.userId,
              tenantId,
              jobId: job.id,
            },
          },
          select: { id: true },
        });
        if (!existing) {
          await this.prisma.jobNotification.create({
            data: {
              userId: alert.userId,
              tenantId,
              jobId: job.id,
              isRead: false,
            },
          });
          matched += 1;
        }
      }
    }

    return matched;
  }

  async ingestNormalizedJob(
    tenantId: string,
    normalized: NormalizedJobInput,
    submittedByUserId?: string | null
  ): Promise<{ created: boolean; duplicate: boolean; job: any }> {
    const existing = await this.findExistingDuplicate(tenantId, normalized);
    if (existing) {
      return { created: false, duplicate: true, job: existing };
    }

    const created = await this.prisma.job.create({
      data: {
        tenantId,
        submittedByUserId: submittedByUserId ?? null,
        title: normalized.title,
        companyName: normalized.companyName,
        companyWebsite: normalized.companyWebsite,
        companyLogoUrl: normalized.companyLogoUrl,
        description: normalized.description,
        location: normalized.location,
        remoteType: normalized.remoteType,
        employmentType: normalized.employmentType,
        experienceMin: normalized.experienceMin,
        experienceMax: normalized.experienceMax,
        salaryMin: normalized.salaryMin,
        salaryMax: normalized.salaryMax,
        salaryCurrency: normalized.salaryCurrency,
        requiredSkills: normalized.requiredSkills,
        jobUrl: normalized.jobUrl,
        canonicalUrl: normalized.canonicalUrl,
        normalizedCompany: normalized.normalizedCompany,
        normalizedTitle: normalized.normalizedTitle,
        sourceName: normalized.sourceName,
        sourceJobId: normalized.sourceJobId,
        postedAt: normalized.postedAt,
        expiresAt: normalized.expiresAt,
        status: 'ACTIVE',
      },
    });

    await this.notifyMatchingAlerts(tenantId, created);
    return { created: true, duplicate: false, job: created };
  }

  async list(userId: string, tenantId: string, query: ListJobsQuery) {
    const [allJobs, savedRows] = await Promise.all([
      this.prisma.job.findMany({
        where: {
          status: 'ACTIVE',
          OR: [{ tenantId }, { isGlobal: true }],
        },
        include: {
          externalMetadata: {
            select: {
              provider: true,
              externalJobId: true,
              boardToken: true,
              department: true,
              office: true,
              applicationUrl: true,
              lastSyncedAt: true,
            },
          },
        },
      }),
      this.prisma.savedJob.findMany({
        where: { userId, tenantId },
        select: { jobId: true, status: true, notes: true, savedAt: true },
      }),
    ]);

    const savedMap = new Map(savedRows.map((s) => [s.jobId, s]));
    const searchTerm = (query.search || query.keyword || '').trim().toLowerCase();
    const companyTerm = (query.company || '').trim().toLowerCase();
    const deptTerm = (query.department || '').trim().toLowerCase();
    const locTerm = (query.location || '').trim().toLowerCase();

    let filtered = allJobs.filter((job: any) => {
      if (searchTerm) {
        const hay = `${job.title} ${job.companyName} ${job.description} ${job.externalMetadata?.department ?? ''} ${(job.requiredSkills ?? []).join(' ')}`.toLowerCase();
        if (!hay.includes(searchTerm)) return false;
      }
      if (companyTerm && !job.companyName.toLowerCase().includes(companyTerm)) {
        return false;
      }
      if (deptTerm) {
        const dept = String(job.externalMetadata?.department ?? '').toLowerCase();
        if (!dept.includes(deptTerm)) return false;
      }
      if (locTerm) {
        if (!job.location || !job.location.toLowerCase().includes(locTerm)) return false;
      }
      if (query.remoteType && job.remoteType !== query.remoteType) return false;
      if (query.employmentType && job.employmentType !== query.employmentType) return false;
      if (query.source && job.sourceName !== query.source) return false;
      if (
        query.experienceLevel &&
        !matchesExperienceLevel(job.experienceMin, job.experienceMax, query.experienceLevel)
      ) {
        return false;
      }
      return true;
    });

    filtered = filtered.sort((a, b) => {
      if (query.sortBy === 'oldest') {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      if (query.sortBy === 'company') {
        return a.companyName.localeCompare(b.companyName);
      }
      if (query.sortBy === 'salaryHigh') {
        return (b.salaryMax ?? b.salaryMin ?? -1) - (a.salaryMax ?? a.salaryMin ?? -1);
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const offset = (query.page - 1) * query.limit;
    const pageItems = filtered.slice(offset, offset + query.limit).map((job) => {
      const saved = savedMap.get(job.id) ?? null;
      return {
        ...job,
        isSaved: Boolean(saved),
        savedStatus: saved?.status ?? null,
      };
    });

    return {
      jobs: pageItems,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
      },
    };
  }

  async getById(id: string, userId: string, tenantId: string) {
    const job = await this.prisma.job.findFirst({
      where: {
        id,
        OR: [{ tenantId }, { isGlobal: true }],
      },
      include: {
        externalMetadata: {
          select: {
            provider: true,
            externalJobId: true,
            boardToken: true,
            department: true,
            office: true,
            applicationUrl: true,
            lastSyncedAt: true,
          },
        },
      },
    });
    if (!job) {
      throw ApiError.notFound('Job not found.');
    }

    const saved = await this.prisma.savedJob.findUnique({
      where: { userId_tenantId_jobId: { userId, tenantId, jobId: job.id } },
      select: { id: true, status: true, notes: true, savedAt: true },
    });

    return {
      ...job,
      isSaved: Boolean(saved),
      savedJob: saved ?? null,
    };
  }

  async createManual(userId: string, tenantId: string, input: ManualJobInput) {
    const normalized: NormalizedJobInput = {
      title: input.title,
      companyName: input.companyName,
      companyWebsite: input.companyWebsite ?? null,
      companyLogoUrl: input.companyLogoUrl ?? null,
      description: input.description,
      location: input.location ?? null,
      remoteType: input.remoteType,
      employmentType: input.employmentType ?? null,
      experienceMin: input.experienceMin ?? null,
      experienceMax: input.experienceMax ?? null,
      salaryMin: input.salaryMin ?? null,
      salaryMax: input.salaryMax ?? null,
      salaryCurrency: input.salaryCurrency ?? null,
      requiredSkills: input.requiredSkills,
      jobUrl: input.jobUrl ?? null,
      canonicalUrl: canonicalizeJobUrl(input.jobUrl ?? null),
      normalizedCompany: normalizeTextKey(input.companyName).slice(0, 160),
      normalizedTitle: normalizeTextKey(input.title).slice(0, 200),
      sourceName: input.sourceName || 'manual',
      sourceJobId: input.sourceJobId ?? null,
      postedAt: (input.postedAt as Date | null) ?? null,
      expiresAt: (input.expiresAt as Date | null) ?? null,
    };

    const result = await this.ingestNormalizedJob(tenantId, normalized, userId);
    if (result.duplicate) {
      throw ApiError.conflict(
        `This job already exists in your workspace (${result.job.title} at ${result.job.companyName}).`,
        'DUPLICATE_JOB'
      );
    }

    return result.job;
  }

  async submitUrl(userId: string, tenantId: string, input: SubmitJobUrlInput) {
    let inspected: UrlSubmissionResult;
    try {
      inspected = await this.urlInspector(input.url);
    } catch (err) {
      throw ApiError.badRequest(
        err instanceof Error ? err.message : 'Invalid job URL.',
        undefined,
        'INVALID_JOB_URL'
      );
    }

    if (
      inspected.parsed &&
      inspected.extracted &&
      input.autoSave &&
      inspected.extracted.title &&
      inspected.extracted.companyName &&
      inspected.extracted.description
    ) {
      const normalized: NormalizedJobInput = {
        title: inspected.extracted.title,
        companyName: inspected.extracted.companyName,
        companyWebsite: null,
        companyLogoUrl: null,
        description: inspected.extracted.description,
        location: inspected.extracted.location ?? null,
        remoteType: inspected.extracted.remoteType ?? 'UNSPECIFIED',
        employmentType: inspected.extracted.employmentType ?? null,
        experienceMin: null,
        experienceMax: null,
        salaryMin: inspected.extracted.salaryMin ?? null,
        salaryMax: inspected.extracted.salaryMax ?? null,
        salaryCurrency: inspected.extracted.salaryCurrency ?? null,
        requiredSkills: [],
        jobUrl: inspected.extracted.jobUrl,
        canonicalUrl: inspected.canonicalUrl,
        normalizedCompany: normalizeTextKey(inspected.extracted.companyName).slice(0, 160),
        normalizedTitle: normalizeTextKey(inspected.extracted.title).slice(0, 200),
        sourceName: inspected.extracted.sourceName || 'user_url',
        sourceJobId: null,
        postedAt: inspected.extracted.postedAt ?? null,
        expiresAt: null,
      };

      const saved = await this.ingestNormalizedJob(tenantId, normalized, userId);
      return {
        ...inspected,
        saved: saved.created,
        duplicate: saved.duplicate,
        job: saved.job,
      };
    }

    return {
      ...inspected,
      saved: false,
      duplicate: false,
    };
  }
}
