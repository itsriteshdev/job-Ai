export type TenantRole = 'OWNER' | 'ADMIN' | 'MEMBER';
export type ProfileVisibility = 'PRIVATE' | 'WORKSPACE';
export type NotificationType = 'INFO' | 'SUCCESS' | 'WARNING' | 'SYSTEM';

export type SkillCategory =
  | 'TECHNICAL'
  | 'PROGRAMMING_LANGUAGE'
  | 'FRAMEWORK'
  | 'DATABASE'
  | 'TOOL'
  | 'SOFT_SKILL';

export type SkillLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';

export type EmploymentType =
  | 'FULL_TIME'
  | 'PART_TIME'
  | 'INTERNSHIP'
  | 'FREELANCE'
  | 'CONTRACT';

export type ResumeFileType = 'PDF' | 'DOCX';

export type ResumeExtractionStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'FAILED'
  | 'OCR_REQUIRED'
  | 'CONFIRMED';

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
}

export interface ApiErrorPayload {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Array<{ field?: string; message: string }>;
    requestId?: string;
  };
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface AuthTenant {
  id: string;
  name: string;
  slug: string;
  isPersonal: boolean;
  role: TenantRole;
}

export interface AuthSessionPayload {
  accessToken: string;
  csrfToken: string;
  user: AuthUser;
  tenant: AuthTenant;
}

export interface MePayload {
  user: AuthUser;
  tenant: AuthTenant;
  workspaces: AuthTenant[];
}

export interface TenantDetail {
  id: string;
  name: string;
  slug: string;
  isPersonal: boolean;
  role: TenantRole;
  memberCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface TenantMember {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: TenantRole;
  joinedAt: string;
}

export interface CompletionSection {
  key:
    | 'personalInfo'
    | 'professionalSummary'
    | 'education'
    | 'skills'
    | 'experience'
    | 'projects'
    | 'certifications';
  label: string;
  weight: number;
  earned: number;
  completed: boolean;
  detail: string;
  path: string;
}

export interface ProfileCompletion {
  percentage: number;
  completedSections: number;
  totalSections: number;
  sections: CompletionSection[];
  missingItems: string[];
  completedCount: number;
  totalCount: number;
  fields: Array<{
    key: 'name' | 'headline' | 'phone' | 'location' | 'bio';
    label: string;
    completed: boolean;
  }>;
}

export interface UserProfile {
  id: string;
  userId: string;
  tenantId: string;
  name: string;
  email: string;
  headline: string;
  phone: string;
  location: string;
  linkedinUrl: string;
  githubUrl: string;
  portfolioUrl: string;
  bio: string;
  professionalSummary: string;
  completion: ProfileCompletion;
  updatedAt: string;
}

export interface EducationItem {
  id: string;
  institution: string;
  degree: string;
  specialization: string | null;
  startYear: number;
  endYear: number | null;
  isCurrent: boolean;
  grade: string | null;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CandidateSkillItem {
  id: string;
  skillId: string;
  name: string;
  normalizedName: string;
  category: SkillCategory;
  level: SkillLevel;
  yearsExperience: number | null;
  isVerified: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExperienceItem {
  id: string;
  company: string;
  jobTitle: string;
  employmentType: EmploymentType;
  location: string | null;
  startDate: string;
  endDate: string | null;
  isCurrent: boolean;
  responsibilities: string[];
  achievements: string[];
  technologies: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ProjectItem {
  id: string;
  name: string;
  description: string;
  technologies: string[];
  githubUrl: string | null;
  liveUrl: string | null;
  startDate: string | null;
  endDate: string | null;
  role: string | null;
  achievements: string[];
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CertificationItem {
  id: string;
  name: string;
  issuingOrganization: string;
  issueDate: string;
  expiryDate: string | null;
  credentialId: string | null;
  credentialUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ResumeItem {
  id: string;
  title: string;
  originalFileName: string;
  fileType: ResumeFileType;
  mimeType: string;
  fileSizeBytes: number;
  isPrimary: boolean;
  versionCount: number;
  latestVersion?: {
    id: string;
    versionNumber: number;
    originalFileName: string;
    fileSizeBytes: number;
    createdAt: string;
  };
  extraction: {
    id: string;
    status: ResumeExtractionStatus;
    rawTextLength: number;
    errorMessage: string | null;
    aiModel: string | null;
    processingMs: number | null;
    confirmedAt: string | null;
    updatedAt: string;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExtractedResumeDraft {
  personalInfo: {
    fullName: string;
    email: string;
    phone: string;
    location: string;
    linkedin: string;
    github: string;
    portfolio: string;
  };
  professionalSummary: string;
  skills: Array<{ name: string; category: string }>;
  education: Array<{
    institution: string;
    degree: string;
    specialization: string;
    startYear: string;
    endYear: string;
    grade: string;
  }>;
  experience: Array<{
    company: string;
    role: string;
    startDate: string;
    endDate: string;
    responsibilities: string[];
  }>;
  projects: Array<{
    name: string;
    description: string;
    technologies: string[];
    githubUrl: string;
  }>;
  certifications: Array<
    | string
    | {
        name: string;
        issuingOrganization?: string;
        issueDate?: string;
        credentialId?: string;
        credentialUrl?: string;
      }
  >;
}

export interface ResumeExtractionResponse {
  resume: {
    id: string;
    title: string;
    originalFileName: string;
    fileType: ResumeFileType;
  };
  extraction: {
    id: string;
    status: ResumeExtractionStatus;
    rawTextLength: number;
    errorMessage: string | null;
    extractedData: ExtractedResumeDraft | null;
    aiModel: string | null;
    processingMs: number | null;
    promptTokens: number | null;
    completionTokens: number | null;
    totalTokens: number | null;
    confirmedAt: string | null;
    updatedAt: string;
  };
}

export interface NotificationPreferences {
  emailEnabled: boolean;
  inAppEnabled: boolean;
  browserEnabled: boolean;
  jobMatchAlerts: boolean;
  applicationUpdates: boolean;
  weeklyDigest: boolean;
  updatedAt: string;
}

export interface PrivacySettings {
  profileVisibility: ProfileVisibility;
  allowAnalytics: boolean;
  updatedAt: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: NotificationType;
  readAt: string | null;
  createdAt: string;
}

export interface DashboardOverview {
  greeting: string;
  user: {
    id: string;
    name: string;
    email: string;
  };
  workspace: {
    id: string;
    name: string;
    slug: string;
    role: TenantRole;
    memberCount: number;
  };
  stats: {
    jobsDiscovered: number;
    matchedJobs: number;
    resumesGenerated: number;
    applicationsSubmitted: number;
  };
  applicationStatusBreakdown: Array<{
    status: string;
    count: number;
  }>;
  jobMatchSummary: {
    averageScore: number | null;
    highMatches: number;
    mediumMatches: number;
    lowMatches: number;
  };
  recentActivity: Array<{
    id: string;
    title: string;
    description: string;
    timestamp: string;
  }>;
  recentNotifications: NotificationItem[];
  unreadNotificationsCount: number;
  profileCompletion: {
    percentage: number;
    completedCount: number;
    totalCount: number;
  };
  dataPhase: {
    phase: number;
    hasJobData: boolean;
    note: string;
  };
}

// ============================================================================
// Phase 3: Job Discovery Engine Types
// ============================================================================

export type RemoteType = 'ONSITE' | 'HYBRID' | 'REMOTE' | 'UNSPECIFIED';
export type JobStatus = 'ACTIVE' | 'EXPIRED' | 'ARCHIVED';
export type JobSourceType =
  | 'MANUAL'
  | 'USER_URL'
  | 'AUTHORIZED_API'
  | 'RSS_FEED'
  | 'EMAIL_ALERT'
  | 'UNSUPPORTED';
export type JobSourceStatus = 'ACTIVE' | 'PAUSED' | 'NOT_CONFIGURED' | 'UNSUPPORTED' | 'ERROR';
export type SavedJobStatus = 'SAVED' | 'SHORTLISTED' | 'PREPARING' | 'APPLIED' | 'ARCHIVED';
export type AlertFrequency = 'INSTANT' | 'DAILY' | 'WEEKLY';

export interface JobItem {
  id: string;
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
  sourceName: string;
  sourceJobId: string | null;
  postedAt: string | null;
  expiresAt: string | null;
  status: JobStatus;
  createdAt: string;
  updatedAt: string;
  isSaved?: boolean;
  savedStatus?: SavedJobStatus | null;
  isGlobal?: boolean;
  externalMetadata?: {
    provider: string;
    externalJobId: string;
    boardToken: string | null;
    department: string | null;
    office: string | null;
    applicationUrl: string | null;
    lastSyncedAt: string;
  } | null;
}

export interface GreenhouseBoardItem {
  id: string;
  companyName: string;
  boardToken: string;
  isActive: boolean;
  lastFetchedAt: string | null;
  lastSyncedAt: string | null;
  lastStatus: 'RUNNING' | 'COMPLETED' | 'PARTIAL' | 'FAILED' | null;
  lastError: string | null;
  activeJobCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface GreenhouseBoardTestResult {
  valid: boolean;
  boardToken: string;
  jobCount: number;
  sampleTitle: string | null;
  error: string | null;
}

export interface GreenhouseSyncSummary {
  boardId: string;
  boardToken: string;
  companyName: string;
  status: 'COMPLETED' | 'FAILED';
  jobsFound: number;
  jobsCreated: number;
  jobsUpdated: number;
  jobsDeactivated: number;
  duplicatesSkipped: number;
  errorMessage: string | null;
  logId: string;
}

export interface SavedJobItem {
  id: string;
  jobId: string;
  savedAt: string;
  notes: string | null;
  status: SavedJobStatus;
  job: JobItem;
}

export interface JobAlertItem {
  id: string;
  alertName: string;
  keywords: string[];
  locations: string[];
  employmentTypes: EmploymentType[];
  experienceLevel: string | null;
  remotePreference: RemoteType | null;
  frequency: AlertFrequency;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface JobSourceItem {
  id: string;
  name: string;
  displayName: string;
  sourceType: JobSourceType;
  status: JobSourceStatus;
  description: string | null;
  complianceNote: string | null;
  lastSyncedAt: string | null;
  connected: boolean;
  statusMessage: string;
  canSync: boolean;
}

export interface JobIngestionLogItem {
  id: string;
  sourceName: string;
  status: 'RUNNING' | 'COMPLETED' | 'PARTIAL' | 'FAILED';
  jobsFound: number;
  jobsCreated: number;
  duplicatesSkipped: number;
  errorMessage: string | null;
  startedAt: string;
  completedAt: string | null;
}

export interface UrlSubmitResponse {
  parsed: boolean;
  requiresManualEntry: boolean;
  canonicalUrl: string;
  reason?: string;
  saved: boolean;
  duplicate: boolean;
  job?: JobItem;
  extracted?: {
    title?: string | null;
    companyName?: string | null;
    description?: string | null;
    location?: string | null;
    remoteType?: RemoteType;
    employmentType?: EmploymentType | null;
    salaryMin?: number | null;
    salaryMax?: number | null;
    salaryCurrency?: string | null;
    jobUrl: string;
    sourceName: string;
  };
}

// ============================================================================
// Phase 4: AI Job Description Analyzer Types
// ============================================================================

export type JobAnalysisStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export type JobSkillCategory =
  | 'PROGRAMMING_LANGUAGE'
  | 'FRAMEWORK'
  | 'LIBRARY'
  | 'DATABASE'
  | 'CLOUD'
  | 'DEVELOPER_TOOL'
  | 'TECHNOLOGY'
  | 'TESTING_TOOL'
  | 'OTHER_TECHNICAL'
  | 'SOFT_SKILL';

export type SkillRequirementType = 'MANDATORY' | 'PREFERRED';
export type SkillImportance = 'HIGH' | 'MEDIUM' | 'LOW';
export type JobRequirementType =
  | 'EDUCATION'
  | 'EXPERIENCE'
  | 'RESPONSIBILITY'
  | 'QUALIFICATION'
  | 'PREFERRED_QUALIFICATION'
  | 'CERTIFICATION'
  | 'BENEFIT'
  | 'ADDITIONAL';

export interface JobSkillRequirementItem {
  id: string;
  skillName: string;
  normalizedSkillName: string;
  category: JobSkillCategory;
  requirementType: SkillRequirementType;
  importance: SkillImportance;
  evidence: string | null;
}

export interface JobRequirementItem {
  id: string;
  requirementType: JobRequirementType;
  description: string;
  isMandatory: boolean;
  evidence: string | null;
}

export interface JobAnalysisItem {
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
  applicationDeadline: string | null;
  rawStructuredOutput: Record<string, any> | null;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  processingMs: number | null;
  retryCount: number;
  errorMessage: string | null;
  analyzedAt: string | null;
  createdAt: string;
  updatedAt: string;
  skills: JobSkillRequirementItem[];
  requirements: JobRequirementItem[];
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
}

export interface JobAnalysisHistoryItem {
  id: string;
  jobId: string;
  analysisId: string;
  descriptionHash: string;
  status: JobAnalysisStatus;
  createdAt: string;
  analysis?: {
    id: string;
    modelName: string;
    analyzedAt: string | null;
    processingMs: number | null;
    totalTokens: number | null;
    errorMessage: string | null;
  };
}

// ============================================================================
// Phase 5: AI Skill Matching Engine Types
// ============================================================================

export type MatchSkillStatus = 'MATCHED' | 'PARTIAL' | 'MISSING';
export type MatchMethod =
  | 'EXACT'
  | 'SYNONYM'
  | 'TAXONOMY_RELATED'
  | 'EMBEDDING_SEMANTIC'
  | 'PROJECT_EVIDENCE'
  | 'UNMATCHED';
export type ConfidenceLevel = 'HIGH' | 'MEDIUM' | 'LOW';

export interface JobMatchSkillItem {
  id: string;
  jobSkillName: string;
  normalizedJobSkill: string;
  category: JobSkillCategory;
  requirementType: SkillRequirementType;
  importance: SkillImportance;
  status: MatchSkillStatus;
  matchMethod: MatchMethod;
  candidateSkillName: string | null;
  normalizationConfidence: number;
  similarityScore: number;
  evidence: string | null;
}

export interface JobMatchItem {
  id: string;
  jobId: string;
  analysisId: string;
  overallScore: number;
  mandatorySkillsScore: number;
  preferredSkillsScore: number;
  softSkillsScore: number;
  experienceScore: number;
  educationScore: number;
  projectRelevanceScore: number;
  certificationBonus: number;
  dataCoveragePercent: number;
  confidenceLevel: ConfidenceLevel;
  strengths: string[];
  recommendations: string[];
  explanation: string;
  scoreBreakdown: Record<string, { score: number; weight: number; applicable: boolean; note: string }>;
  usedEmbeddings: boolean;
  matchedAt: string;
  skills: JobMatchSkillItem[];
  job: {
    id: string;
    title: string;
    companyName: string;
    location: string | null;
    remoteType: RemoteType;
    employmentType: EmploymentType | null;
    jobUrl: string | null;
  };
}

export interface JobMatchSummaryStats {
  totalMatched: number;
  averageScore: number | null;
  highMatches: number;
  mediumMatches: number;
  lowMatches: number;
}

// ============================================================================
// Phase 6: AI Resume Generator Types
// ============================================================================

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

export interface ResumeContent {
  personalInfo: {
    fullName: string;
    email: string;
    phone: string | null;
    location: string | null;
    linkedinUrl: string | null;
    githubUrl: string | null;
    portfolioUrl: string | null;
    headline: string | null;
  };
  professionalSummary: string;
  skills: {
    programmingLanguages: string[];
    frameworks: string[];
    databases: string[];
    developerTools: string[];
    cloudTechnologies: string[];
    otherTechnicalSkills: string[];
    softSkills: string[];
  };
  experience: Array<{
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
  education: Array<{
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
    issueDate: string;
    credentialId: string | null;
    credentialUrl: string | null;
  }>;
  optionalSections: Array<{
    id: string;
    heading: string;
    items: string[];
  }>;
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

export interface ResumeTemplateItem {
  id: string;
  name: string;
  description: string;
  templateKey: ResumeTemplateKey;
  isActive: boolean;
}

export interface ResumeExportItem {
  id: string;
  generatedResumeId: string;
  fileFormat: string;
  fileSize: number;
  createdAt: string;
}

export interface GeneratedResumeItem {
  id: string;
  jobId: string;
  matchId: string | null;
  title: string;
  templateId: string;
  status: 'DRAFT' | 'GENERATED' | 'EXPORTED' | 'ARCHIVED';
  content: ResumeContent;
  atsReport: AtsReport;
  validationWarnings: string[];
  currentVersion: number;
  generationModel: string | null;
  createdAt: string;
  updatedAt: string;
  template: ResumeTemplateItem;
  job: {
    id: string;
    title: string;
    companyName: string;
    location: string | null;
  };
  exports: ResumeExportItem[];
}

export interface GeneratedResumeHistoryItem {
  id: string;
  generatedResumeId: string;
  versionNumber: number;
  content: ResumeContent;
  generationModel: string | null;
  note: string | null;
  createdAt: string;
}

// ============================================================================
// Phase 7: LangSmith Integration, AI Observability & Evaluation Types
// ============================================================================

export type AIWorkflowType =
  | 'RESUME_EXTRACTION'
  | 'JOB_ANALYSIS'
  | 'SKILL_MATCHING'
  | 'RESUME_GENERATION';

export type AIExecutionStatus =
  | 'SUCCESS'
  | 'FAILED'
  | 'VALIDATION_FAILED'
  | 'TIMEOUT'
  | 'RATE_LIMITED'
  | 'OCR_REQUIRED';

export interface LangSmithIntegrationStatus {
  tracingEnabled: boolean;
  configured: boolean;
  connected: boolean;
  status: 'CONNECTED' | 'DISCONNECTED' | 'NOT_CONFIGURED';
  activeProject: string;
  environment: string;
  endpoint: string;
  projectUrl: string | null;
  lastSuccessfulTraceAt: string | null;
  lastError: string | null;
  lastErrorAt: string | null;
}

export interface ObservabilityOverview {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  successRatePercent: number | null;
  averageLatencyMs: number | null;
  totalTokensReported: number;
  tokenReportedRequests: number;
  averageTokensPerReportedRequest: number | null;
  integration: LangSmithIntegrationStatus;
}

export interface ObservabilityMetrics {
  timeSeries: Array<{
    date: string;
    totalRequests: number;
    successCount: number;
    failureCount: number;
    totalTokens: number;
    tokenReportedCount: number;
    avgLatencyMs: number;
  }>;
  byModel: Array<{
    modelName: string;
    totalRequests: number;
    successCount: number;
    failureCount: number;
    totalTokens: number;
    tokenReportedCount: number;
  }>;
}

export interface WorkflowMonitoringItem {
  workflowType: AIWorkflowType;
  workflowName: string;
  totalExecutions: number;
  successfulExecutions: number;
  failedExecutions: number;
  averageLatencyMs: number | null;
  lastExecutedAt: string | null;
}

export interface AIExecutionItem {
  id: string;
  userHash: string;
  workflowType: AIWorkflowType;
  workflowName: string;
  workflowVersion: string;
  status: AIExecutionStatus;
  provider: string;
  modelName: string;
  environment: string;
  durationMs: number;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  tokenUsageAvailable: boolean;
  errorCategory: string | null;
  errorMessage: string | null;
  langsmithRunId: string | null;
  langsmithTraceUrl: string | null;
  createdAt: string;
}

export interface AIEvaluationDatasetItem {
  datasetName: string;
  workflowType: AIWorkflowType;
  description: string;
  metricLabel: string;
  syntheticOnly: boolean;
  caseCount: number;
  cases: Array<{
    caseKey: string;
    caseName: string;
    description: string;
  }>;
}

export interface AIEvaluationRunItem {
  id: string;
  datasetName: string;
  workflowType: AIWorkflowType;
  status: 'RUNNING' | 'COMPLETED' | 'FAILED';
  totalCases: number;
  passedCases: number;
  failedCases: number;
  evaluationScore: number;
  metricLabel: string;
  langsmithProject: string | null;
  environment: string;
  startedAt: string;
  completedAt: string | null;
  results: Array<{
    id: string;
    caseKey: string;
    caseName: string;
    passed: boolean;
    score: number;
    failureDetails: string | null;
    durationMs: number;
  }>;
}
