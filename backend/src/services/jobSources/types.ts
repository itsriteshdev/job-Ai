import type { EmploymentType, JobSourceStatus, JobSourceType, RemoteType } from '@prisma/client';

export interface RawExternalJob {
  sourceJobId?: string | null;
  title: string;
  companyName: string;
  companyWebsite?: string | null;
  companyLogoUrl?: string | null;
  description: string;
  location?: string | null;
  remoteType?: RemoteType;
  employmentType?: EmploymentType | null;
  experienceMin?: number | null;
  experienceMax?: number | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string | null;
  requiredSkills?: string[];
  jobUrl?: string | null;
  postedAt?: Date | null;
  expiresAt?: Date | null;
}

export interface NormalizedJobInput {
  title: string;
  companyName: string;
  companyWebsite: string | null;
  companyLogoUrl: string | null;
  description: string;
  location: string | null;
  remoteType: RemoteType;
  employmentType: EmploymentType | null;
  experienceMin: number | null;
  experienceMax: number | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  requiredSkills: string[];
  jobUrl: string | null;
  canonicalUrl: string | null;
  normalizedCompany: string;
  normalizedTitle: string;
  sourceName: string;
  sourceJobId: string | null;
  postedAt: Date | null;
  expiresAt: Date | null;
}

export interface SourceStatusSummary {
  name: string;
  displayName: string;
  sourceType: JobSourceType;
  status: JobSourceStatus;
  connected: boolean;
  message: string;
  complianceNote: string;
}

export interface JobSourceAdapter {
  readonly sourceName: string;
  readonly displayName: string;
  readonly sourceType: JobSourceType;
  readonly description: string;
  readonly complianceNote: string;
  validateConnection(): Promise<{ connected: boolean; message: string }>;
  fetchJobs(params?: { limit?: number }): Promise<RawExternalJob[]>;
  normalizeJob(raw: RawExternalJob): NormalizedJobInput;
  getSourceStatus(): Promise<SourceStatusSummary>;
}
