import type {
  EmploymentType,
  JobAnalysisStatus,
  JobRequirementType,
  JobSkillCategory,
  RemoteType,
  SkillImportance,
  SkillRequirementType,
} from '@prisma/client';
import type { AiJobAnalysisOutput } from './jobAnalysis.schema';

export interface JobAnalysisAiResult {
  data: AiJobAnalysisOutput;
  modelName: string;
  processingMs: number;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  retryCount: number;
}

export interface JobAnalysisAiClient {
  analyzeJobDescription(params: {
    title: string;
    companyName: string;
    location: string | null;
    description: string;
  }): Promise<JobAnalysisAiResult>;
}

export interface JobSkillRequirementDTO {
  id: string;
  skillName: string;
  normalizedSkillName: string;
  category: JobSkillCategory;
  requirementType: SkillRequirementType;
  importance: SkillImportance;
  evidence: string | null;
}

export interface JobRequirementDTO {
  id: string;
  requirementType: JobRequirementType;
  description: string;
  isMandatory: boolean;
  evidence: string | null;
}

export interface JobAnalysisDTO {
  id: string;
  jobId: string;
  status: JobAnalysisStatus;
  modelName: string;
  descriptionHash: string;
  jobCategory: string | null;
  department: string | null;
  employmentType: EmploymentType | null;
  remoteType: RemoteType | null;
  experienceMin: number | null;
  experienceMax: number | null;
  fresherEligible: boolean | null;
  minimumEducation: string | null;
  summary: string | null;
  responsibilities: string[];
  qualifications: string[];
  preferredQualifications: string[];
  additionalRequirements: string[];
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  applicationDeadline: Date | null;
  rawStructuredOutput: unknown;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  processingMs: number | null;
  retryCount: number;
  errorMessage: string | null;
  analyzedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  skills: JobSkillRequirementDTO[];
  requirements: JobRequirementDTO[];
  job?: {
    id: string;
    title: string;
    companyName: string;
    location: string | null;
    remoteType: RemoteType;
    employmentType: EmploymentType | null;
    jobUrl: string | null;
    sourceName: string;
  };
  cached?: boolean;
  stale?: boolean;
}
