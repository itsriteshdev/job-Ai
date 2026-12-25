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
