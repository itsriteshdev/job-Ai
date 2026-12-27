export type ResumeTemplateKey =
  | 'ats-classic'
  | 'modern-professional'
  | 'minimal'
  | 'developer';

export type ResumeSectionKey =
  | 'summary'
  | 'skills'
  | 'experience'
  | 'projects'
  | 'education'
  | 'certifications'
  | 'optional';

export interface ResumePersonalInfo {
  fullName: string;
  email: string;
  phone: string | null;
  location: string | null;
  linkedinUrl: string | null;
  githubUrl: string | null;
  portfolioUrl: string | null;
  headline: string | null;
}

export interface ResumeSkillsGroup {
  programmingLanguages: string[];
  frameworks: string[];
  databases: string[];
  developerTools: string[];
  cloudTechnologies: string[];
  otherTechnicalSkills: string[];
  softSkills: string[];
}

export interface ResumeExperienceEntry {
  company: string;
  jobTitle: string;
  employmentType: string;
  location: string | null;
  startDate: string;
  endDate: string | null;
  isCurrent: boolean;
  responsibilities: string[];
  achievements: string[];
  technologies: string[];
}

export interface ResumeProjectEntry {
  name: string;
  description: string;
  role: string | null;
  technologies: string[];
  achievements: string[];
  githubUrl: string | null;
  liveUrl: string | null;
}

export interface ResumeEducationEntry {
  institution: string;
  degree: string;
  specialization: string | null;
  startYear: number;
  endYear: number | null;
  isCurrent: boolean;
  grade: string | null;
}

export interface ResumeCertificationEntry {
  name: string;
  issuingOrganization: string;
  issueDate: string;
  credentialId: string | null;
  credentialUrl: string | null;
}

export interface ResumeOptionalSection {
  id: string;
  heading: string;
  items: string[];
}

export interface ResumeContent {
  personalInfo: ResumePersonalInfo;
  professionalSummary: string;
  skills: ResumeSkillsGroup;
  experience: ResumeExperienceEntry[];
  projects: ResumeProjectEntry[];
  education: ResumeEducationEntry[];
  certifications: ResumeCertificationEntry[];
  optionalSections: ResumeOptionalSection[];
  sectionOrder: ResumeSectionKey[];
}

export interface AtsReport {
  disclaimer: string;
  keywordCoveragePercent: number;
  requiredSkillCoveragePercent: number;
  jobTitleRelevancePercent: number;
  sectionCompletenessPercent: number;
  readabilityPercent: number;
  dateConsistency: 'Consistent' | 'Needs Review';
  standardHeadings: boolean;
  contentWordCount: number;
  contentLengthStatus: 'Optimal' | 'Too Short' | 'Too Long';
  formattingCompatibility: 'Good' | 'Fair';
  matchedKeywords: string[];
  missingVerifiedKeywords: string[];
  missingProfileKeywords: string[];
  recommendations: string[];
  suggestions: string[];
  calculatedAt: string;
}

export interface VerifiedCandidateSnapshot {
  userId: string;
  tenantId: string;
  candidateProfileId: string;
  fullName: string;
  email: string;
  phone: string | null;
  location: string | null;
  linkedinUrl: string | null;
  githubUrl: string | null;
  portfolioUrl: string | null;
  headline: string | null;
  professionalSummary: string | null;
  skills: Array<{
    name: string;
    category: string;
    level: string;
    yearsExperience: number | null;
    isVerified: boolean;
  }>;
  experiences: Array<{
    company: string;
    jobTitle: string;
    employmentType: string;
    location: string | null;
    startDate: Date;
    endDate: Date | null;
    isCurrent: boolean;
    responsibilities: string[];
    achievements: string[];
    technologies: string[];
  }>;
  projects: Array<{
    name: string;
    description: string;
    role: string | null;
    technologies: string[];
    achievements: string[];
    githubUrl: string | null;
    liveUrl: string | null;
  }>;
  educations: Array<{
    institution: string;
    degree: string;
    specialization: string | null;
    startYear: number;
    endYear: number | null;
    isCurrent: boolean;
    grade: string | null;
  }>;
  certifications: Array<{
    name: string;
    issuingOrganization: string;
    issueDate: Date;
    credentialId: string | null;
    credentialUrl: string | null;
  }>;
}

export interface JobContextSnapshot {
  jobId: string;
  title: string;
  companyName: string;
  location: string | null;
  analysisId: string;
  summary: string | null;
  responsibilities: string[];
  qualifications: string[];
  preferredQualifications: string[];
  requiredSkills: Array<{
    skillName: string;
    normalizedSkillName: string;
    category: string;
    requirementType: 'MANDATORY' | 'PREFERRED';
    importance: 'HIGH' | 'MEDIUM' | 'LOW';
  }>;
  matchId: string | null;
  overallScore: number | null;
  matchedSkills: string[];
  missingSkills: string[];
}

export interface ResumeGeneratorAiResult {
  content: Partial<ResumeContent>;
  modelName: string;
  processingMs: number;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  retryCount: number;
}

export interface ResumeGeneratorAiClient {
  generateResumeContent(
    candidate: VerifiedCandidateSnapshot,
    jobContext: JobContextSnapshot
  ): Promise<ResumeGeneratorAiResult>;
}

export interface ResumePdfRenderer {
  renderPdf(html: string): Promise<Buffer>;
}
