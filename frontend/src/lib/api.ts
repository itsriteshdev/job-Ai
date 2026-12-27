import { apiClient } from '@/lib/apiClient';
import type {
  AIEvaluationDatasetItem,
  AIEvaluationRunItem,
  AIExecutionItem,
  AIExecutionStatus,
  AIWorkflowType,
  AlertFrequency,
  ApiSuccess,
  AuthSessionPayload,
  CandidateSkillItem,
  CertificationItem,
  DashboardOverview,
  EducationItem,
  EmploymentType,
  ExperienceItem,
  GeneratedResumeHistoryItem,
  GeneratedResumeItem,
  GreenhouseBoardItem,
  GreenhouseBoardTestResult,
  GreenhouseSyncSummary,
  JobAlertItem,
  JobAnalysisHistoryItem,
  JobAnalysisItem,
  JobIngestionLogItem,
  JobItem,
  JobMatchItem,
  JobMatchSummaryStats,
  JobSourceItem,
  LangSmithIntegrationStatus,
  MePayload,
  NotificationItem,
  NotificationPreferences,
  ObservabilityMetrics,
  ObservabilityOverview,
  PrivacySettings,
  ProfileCompletion,
  ProjectItem,
  RemoteType,
  ResumeContent,
  ResumeExportItem,
  ResumeExtractionResponse,
  ResumeItem,
  ResumeTemplateItem,
  ResumeTemplateKey,
  SavedJobItem,
  SavedJobStatus,
  SkillCategory,
  SkillLevel,
  TenantDetail,
  TenantMember,
  UrlSubmitResponse,
  UserProfile,
  WorkflowMonitoringItem,
} from '@/types/api';

export const authApi = {
  register: async (payload: {
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
  }): Promise<AuthSessionPayload> => {
    const res = await apiClient.post<ApiSuccess<AuthSessionPayload>>('/auth/register', payload);
    return res.data.data;
  },

  login: async (payload: {
    email: string;
    password: string;
    rememberMe?: boolean;
  }): Promise<AuthSessionPayload> => {
    const res = await apiClient.post<ApiSuccess<AuthSessionPayload>>('/auth/login', payload);
    return res.data.data;
  },

  logout: async (): Promise<void> => {
    await apiClient.post('/auth/logout');
  },

  me: async (): Promise<MePayload> => {
    const res = await apiClient.get<ApiSuccess<MePayload>>('/auth/me');
    return res.data.data;
  },

  forgotPassword: async (payload: { email: string }): Promise<{ message: string }> => {
    const res = await apiClient.post<ApiSuccess<{ message: string }>>(
      '/auth/forgot-password',
      payload
    );
    return res.data.data;
  },

  resetPassword: async (payload: {
    token: string;
    password: string;
    confirmPassword: string;
  }): Promise<{ message: string }> => {
    const res = await apiClient.post<ApiSuccess<{ message: string }>>(
      '/auth/reset-password',
      payload
    );
    return res.data.data;
  },
};

export const dashboardApi = {
  getOverview: async (): Promise<DashboardOverview> => {
    const res = await apiClient.get<ApiSuccess<DashboardOverview>>('/dashboard/overview');
    return res.data.data;
  },
};

export const profileApi = {
  get: async (): Promise<UserProfile> => {
    const res = await apiClient.get<ApiSuccess<UserProfile>>('/profile');
    return res.data.data;
  },

  update: async (payload: {
    name: string;
    headline?: string;
    phone?: string;
    location?: string;
    linkedinUrl?: string;
    githubUrl?: string;
    portfolioUrl?: string;
    bio?: string;
    professionalSummary?: string;
  }): Promise<UserProfile> => {
    const res = await apiClient.put<ApiSuccess<UserProfile>>('/profile', payload);
    return res.data.data;
  },

  getCompletion: async (): Promise<ProfileCompletion> => {
    const res = await apiClient.get<ApiSuccess<ProfileCompletion>>('/profile/completion');
    return res.data.data;
  },
};

export const educationApi = {
  list: async (): Promise<EducationItem[]> => {
    const res = await apiClient.get<ApiSuccess<{ education: EducationItem[] }>>('/education');
    return res.data.data.education;
  },
  create: async (payload: {
    institution: string;
    degree: string;
    specialization?: string | null;
    startYear: number;
    endYear?: number | null;
    isCurrent?: boolean;
    grade?: string | null;
    description?: string | null;
  }): Promise<EducationItem> => {
    const res = await apiClient.post<ApiSuccess<EducationItem>>('/education', payload);
    return res.data.data;
  },
  update: async (
    id: string,
    payload: {
      institution: string;
      degree: string;
      specialization?: string | null;
      startYear: number;
      endYear?: number | null;
      isCurrent?: boolean;
      grade?: string | null;
      description?: string | null;
    }
  ): Promise<EducationItem> => {
    const res = await apiClient.put<ApiSuccess<EducationItem>>(`/education/${id}`, payload);
    return res.data.data;
  },
  remove: async (id: string): Promise<void> => {
    await apiClient.delete(`/education/${id}`);
  },
};

export const skillsApi = {
  list: async (params?: { search?: string; category?: SkillCategory }): Promise<CandidateSkillItem[]> => {
    const res = await apiClient.get<ApiSuccess<{ skills: CandidateSkillItem[] }>>('/skills', {
      params,
    });
    return res.data.data.skills;
  },
  create: async (payload: {
    name: string;
    category: SkillCategory;
    level: SkillLevel;
    yearsExperience?: number | null;
    isVerified?: boolean;
  }): Promise<CandidateSkillItem> => {
    const res = await apiClient.post<ApiSuccess<CandidateSkillItem>>('/skills', payload);
    return res.data.data;
  },
  update: async (
    id: string,
    payload: {
      category?: SkillCategory;
      level?: SkillLevel;
      yearsExperience?: number | null;
      isVerified?: boolean;
    }
  ): Promise<CandidateSkillItem> => {
    const res = await apiClient.put<ApiSuccess<CandidateSkillItem>>(`/skills/${id}`, payload);
    return res.data.data;
  },
  remove: async (id: string): Promise<void> => {
    await apiClient.delete(`/skills/${id}`);
  },
};

export const experienceApi = {
  list: async (): Promise<ExperienceItem[]> => {
    const res = await apiClient.get<ApiSuccess<{ experience: ExperienceItem[] }>>('/experience');
    return res.data.data.experience;
  },
  create: async (payload: {
    company: string;
    jobTitle: string;
    employmentType: EmploymentType;
    location?: string | null;
    startDate: string;
    endDate?: string | null;
    isCurrent?: boolean;
    responsibilities?: string[];
    achievements?: string[];
    technologies?: string[];
  }): Promise<ExperienceItem> => {
    const res = await apiClient.post<ApiSuccess<ExperienceItem>>('/experience', payload);
    return res.data.data;
  },
  update: async (
    id: string,
    payload: {
      company: string;
      jobTitle: string;
      employmentType: EmploymentType;
      location?: string | null;
      startDate: string;
      endDate?: string | null;
      isCurrent?: boolean;
      responsibilities?: string[];
      achievements?: string[];
      technologies?: string[];
    }
  ): Promise<ExperienceItem> => {
    const res = await apiClient.put<ApiSuccess<ExperienceItem>>(`/experience/${id}`, payload);
    return res.data.data;
  },
  remove: async (id: string): Promise<void> => {
    await apiClient.delete(`/experience/${id}`);
  },
};

export const projectsApi = {
  list: async (): Promise<ProjectItem[]> => {
    const res = await apiClient.get<ApiSuccess<{ projects: ProjectItem[] }>>('/projects');
    return res.data.data.projects;
  },
  create: async (payload: {
    name: string;
    description: string;
    technologies?: string[];
    githubUrl?: string | null;
    liveUrl?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    role?: string | null;
    achievements?: string[];
  }): Promise<ProjectItem> => {
    const res = await apiClient.post<ApiSuccess<ProjectItem>>('/projects', payload);
    return res.data.data;
  },
  update: async (
    id: string,
    payload: {
      name: string;
      description: string;
      technologies?: string[];
      githubUrl?: string | null;
      liveUrl?: string | null;
      startDate?: string | null;
      endDate?: string | null;
      role?: string | null;
      achievements?: string[];
    }
  ): Promise<ProjectItem> => {
    const res = await apiClient.put<ApiSuccess<ProjectItem>>(`/projects/${id}`, payload);
    return res.data.data;
  },
  reorder: async (orderedIds: string[]): Promise<ProjectItem[]> => {
    const res = await apiClient.patch<ApiSuccess<{ projects: ProjectItem[] }>>(
      '/projects/reorder',
      { orderedIds }
    );
    return res.data.data.projects;
  },
  remove: async (id: string): Promise<void> => {
    await apiClient.delete(`/projects/${id}`);
  },
};

export const certificationsApi = {
  list: async (): Promise<CertificationItem[]> => {
    const res = await apiClient.get<ApiSuccess<{ certifications: CertificationItem[] }>>(
      '/certifications'
    );
    return res.data.data.certifications;
  },
  create: async (payload: {
    name: string;
    issuingOrganization: string;
    issueDate: string;
    expiryDate?: string | null;
    credentialId?: string | null;
    credentialUrl?: string | null;
  }): Promise<CertificationItem> => {
    const res = await apiClient.post<ApiSuccess<CertificationItem>>('/certifications', payload);
    return res.data.data;
  },
  update: async (
    id: string,
    payload: {
      name: string;
      issuingOrganization: string;
      issueDate: string;
      expiryDate?: string | null;
      credentialId?: string | null;
      credentialUrl?: string | null;
    }
  ): Promise<CertificationItem> => {
    const res = await apiClient.put<ApiSuccess<CertificationItem>>(
      `/certifications/${id}`,
      payload
    );
    return res.data.data;
  },
  remove: async (id: string): Promise<void> => {
    await apiClient.delete(`/certifications/${id}`);
  },
};

export const resumesApi = {
  list: async (): Promise<ResumeItem[]> => {
    const res = await apiClient.get<ApiSuccess<{ resumes: ResumeItem[] }>>('/resumes');
    return res.data.data.resumes;
  },
  upload: async (
    file: File,
    title?: string,
    onProgress?: (percent: number) => void
  ): Promise<ResumeItem> => {
    const formData = new FormData();
    formData.append('file', file);
    if (title?.trim()) formData.append('title', title.trim());
    const res = await apiClient.post<ApiSuccess<ResumeItem>>('/resumes/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (evt) => {
        if (evt.total && onProgress) {
          onProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      },
    });
    return res.data.data;
  },
  setPrimary: async (id: string): Promise<ResumeItem> => {
    const res = await apiClient.patch<ApiSuccess<ResumeItem>>(`/resumes/${id}/primary`);
    return res.data.data;
  },
  remove: async (id: string): Promise<void> => {
    await apiClient.delete(`/resumes/${id}`);
  },
  downloadBlob: async (id: string, fallbackName: string): Promise<void> => {
    const res = await apiClient.get<Blob>(`/resumes/${id}/download`, {
      responseType: 'blob',
    });
    const url = URL.createObjectURL(res.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = fallbackName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
  extract: async (id: string) => {
    const res = await apiClient.post<ApiSuccess<ResumeExtractionResponse['extraction']>>(
      `/resumes/${id}/extract`
    );
    return res.data.data;
  },
  getExtraction: async (id: string): Promise<ResumeExtractionResponse> => {
    const res = await apiClient.get<ApiSuccess<ResumeExtractionResponse>>(
      `/resumes/${id}/extraction`
    );
    return res.data.data;
  },
  confirmExtraction: async (
    id: string,
    payload: Record<string, unknown>
  ): Promise<{ message: string; summary: Record<string, number | boolean> }> => {
    const res = await apiClient.post<
      ApiSuccess<{ message: string; summary: Record<string, number | boolean> }>
    >(`/resumes/${id}/confirm-extraction`, payload);
    return res.data.data;
  },
};

export const settingsApi = {
  getNotifications: async (): Promise<NotificationPreferences> => {
    const res = await apiClient.get<ApiSuccess<NotificationPreferences>>('/settings/notifications');
    return res.data.data;
  },

  updateNotifications: async (
    payload: Omit<NotificationPreferences, 'updatedAt'>
  ): Promise<NotificationPreferences> => {
    const res = await apiClient.put<ApiSuccess<NotificationPreferences>>(
      '/settings/notifications',
      payload
    );
    return res.data.data;
  },

  getPrivacy: async (): Promise<PrivacySettings> => {
    const res = await apiClient.get<ApiSuccess<PrivacySettings>>('/settings/privacy');
    return res.data.data;
  },

  updatePrivacy: async (payload: {
    profileVisibility: 'PRIVATE' | 'WORKSPACE';
    allowAnalytics: boolean;
  }): Promise<PrivacySettings> => {
    const res = await apiClient.put<ApiSuccess<PrivacySettings>>('/settings/privacy', payload);
    return res.data.data;
  },

  changePassword: async (payload: {
    currentPassword: string;
    newPassword: string;
    confirmNewPassword: string;
  }): Promise<{ message: string }> => {
    const res = await apiClient.put<ApiSuccess<{ message: string }>>(
      '/settings/password',
      payload
    );
    return res.data.data;
  },

  deleteAccount: async (payload: {
    password: string;
    confirmation: 'DELETE';
  }): Promise<{ message: string }> => {
    const res = await apiClient.delete<ApiSuccess<{ message: string }>>('/settings/account', {
      data: payload,
    });
    return res.data.data;
  },
};

export const tenantsApi = {
  getCurrent: async (): Promise<TenantDetail> => {
    const res = await apiClient.get<ApiSuccess<TenantDetail>>('/tenants/current');
    return res.data.data;
  },

  getMembers: async (): Promise<TenantMember[]> => {
    const res = await apiClient.get<ApiSuccess<{ members: TenantMember[] }>>('/tenants/members');
    return res.data.data.members;
  },

  updateName: async (name: string): Promise<TenantDetail> => {
    const res = await apiClient.put<ApiSuccess<TenantDetail>>('/tenants/current', { name });
    return res.data.data;
  },
};

export const notificationsApi = {
  list: async (limit = 20): Promise<{ notifications: NotificationItem[]; unreadCount: number }> => {
    const res = await apiClient.get<
      ApiSuccess<{ notifications: NotificationItem[]; unreadCount: number }>
    >(`/notifications?limit=${limit}`);
    return res.data.data;
  },
};

export const jobsApi = {
  list: async (params?: {
    search?: string;
    company?: string;
    department?: string;
    location?: string;
    remoteType?: RemoteType;
    employmentType?: EmploymentType;
    experienceLevel?: 'entry' | 'mid' | 'senior' | 'lead';
    source?: string;
    page?: number;
    limit?: number;
    sortBy?: 'newest' | 'oldest' | 'salaryHigh' | 'company';
  }): Promise<{
    jobs: JobItem[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> => {
    const res = await apiClient.get<
      ApiSuccess<{
        jobs: JobItem[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
      }>
    >('/jobs', { params });
    return res.data.data;
  },

  getById: async (id: string): Promise<JobItem> => {
    const res = await apiClient.get<ApiSuccess<JobItem>>(`/jobs/${id}`);
    return res.data.data;
  },

  createManual: async (payload: {
    title: string;
    companyName: string;
    companyWebsite?: string | null;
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
    sourceName?: string;
  }): Promise<JobItem> => {
    const res = await apiClient.post<ApiSuccess<JobItem>>('/jobs/manual', payload);
    return res.data.data;
  },

  submitUrl: async (url: string, autoSave = false): Promise<UrlSubmitResponse> => {
    const res = await apiClient.post<ApiSuccess<UrlSubmitResponse>>('/jobs/submit-url', {
      url,
      autoSave,
    });
    return res.data.data;
  },
};

export const savedJobsApi = {
  list: async (): Promise<SavedJobItem[]> => {
    const res = await apiClient.get<ApiSuccess<{ savedJobs: SavedJobItem[] }>>('/saved-jobs');
    return res.data.data.savedJobs;
  },
  save: async (jobId: string, notes?: string, status: SavedJobStatus = 'SAVED') => {
    const res = await apiClient.post<ApiSuccess<SavedJobItem>>(`/saved-jobs/${jobId}`, {
      notes: notes || null,
      status,
    });
    return res.data.data;
  },
  update: async (jobId: string, payload: { notes?: string | null; status?: SavedJobStatus }) => {
    const res = await apiClient.patch<ApiSuccess<SavedJobItem>>(`/saved-jobs/${jobId}`, payload);
    return res.data.data;
  },
  remove: async (jobId: string): Promise<void> => {
    await apiClient.delete(`/saved-jobs/${jobId}`);
  },
};

export const jobAlertsApi = {
  list: async (): Promise<JobAlertItem[]> => {
    const res = await apiClient.get<ApiSuccess<{ alerts: JobAlertItem[] }>>('/job-alerts');
    return res.data.data.alerts;
  },
  create: async (payload: {
    alertName: string;
    keywords: string[];
    locations: string[];
    employmentTypes: EmploymentType[];
    experienceLevel?: string | null;
    remotePreference?: RemoteType | null;
    frequency: AlertFrequency;
  }): Promise<JobAlertItem> => {
    const res = await apiClient.post<ApiSuccess<JobAlertItem>>('/job-alerts', payload);
    return res.data.data;
  },
  update: async (
    id: string,
    payload: {
      alertName: string;
      keywords: string[];
      locations: string[];
      employmentTypes: EmploymentType[];
      experienceLevel?: string | null;
      remotePreference?: RemoteType | null;
      frequency: AlertFrequency;
      isActive?: boolean;
    }
  ): Promise<JobAlertItem> => {
    const res = await apiClient.put<ApiSuccess<JobAlertItem>>(`/job-alerts/${id}`, payload);
    return res.data.data;
  },
  toggle: async (id: string): Promise<JobAlertItem> => {
    const res = await apiClient.patch<ApiSuccess<JobAlertItem>>(`/job-alerts/${id}/toggle`);
    return res.data.data;
  },
  remove: async (id: string): Promise<void> => {
    await apiClient.delete(`/job-alerts/${id}`);
  },
};

export const jobSourcesApi = {
  list: async (): Promise<JobSourceItem[]> => {
    const res = await apiClient.get<ApiSuccess<{ sources: JobSourceItem[] }>>('/job-sources');
    return res.data.data.sources;
  },
  sync: async (id: string): Promise<{ mode: string; log: JobIngestionLogItem }> => {
    const res = await apiClient.post<
      ApiSuccess<{ mode: string; log: JobIngestionLogItem }>
    >(`/job-sources/${id}/sync`);
    return res.data.data;
  },
  listLogs: async (): Promise<JobIngestionLogItem[]> => {
    const res = await apiClient.get<ApiSuccess<{ logs: JobIngestionLogItem[] }>>(
      '/job-sources/ingestion-logs'
    );
    return res.data.data.logs;
  },

  listGreenhouseBoards: async (): Promise<GreenhouseBoardItem[]> => {
    const res = await apiClient.get<ApiSuccess<{ boards: GreenhouseBoardItem[] }>>(
      '/job-sources/greenhouse'
    );
    return res.data.data.boards;
  },

  testGreenhouseBoard: async (boardToken: string): Promise<GreenhouseBoardTestResult> => {
    const res = await apiClient.post<ApiSuccess<GreenhouseBoardTestResult>>(
      '/job-sources/greenhouse/test',
      { boardToken }
    );
    return res.data.data;
  },

  addGreenhouseBoard: async (payload: {
    companyName: string;
    boardToken: string;
    validateLive?: boolean;
  }): Promise<GreenhouseBoardItem> => {
    const res = await apiClient.post<ApiSuccess<GreenhouseBoardItem>>(
      '/job-sources/greenhouse',
      payload
    );
    return res.data.data;
  },

  toggleGreenhouseBoard: async (id: string): Promise<GreenhouseBoardItem> => {
    const res = await apiClient.patch<ApiSuccess<GreenhouseBoardItem>>(
      `/job-sources/greenhouse/${id}/toggle`
    );
    return res.data.data;
  },

  deleteGreenhouseBoard: async (id: string): Promise<void> => {
    await apiClient.delete(`/job-sources/greenhouse/${id}`);
  },

  syncGreenhouseBoard: async (id: string): Promise<GreenhouseSyncSummary> => {
    const res = await apiClient.post<ApiSuccess<GreenhouseSyncSummary>>(
      `/job-sources/greenhouse/${id}/sync`
    );
    return res.data.data;
  },

  syncAllGreenhouseBoards: async (): Promise<{
    boardsSynced: number;
    succeeded: number;
    failed: number;
    summaries: GreenhouseSyncSummary[];
  }> => {
    const res = await apiClient.post<
      ApiSuccess<{
        boardsSynced: number;
        succeeded: number;
        failed: number;
        summaries: GreenhouseSyncSummary[];
      }>
    >('/job-sources/greenhouse/sync-all');
    return res.data.data;
  },
};

export const jobAnalysisApi = {
  analyze: async (
    jobId: string,
    sync = true
  ): Promise<{ analysis: JobAnalysisItem; cached: boolean; mode: string }> => {
    const res = await apiClient.post<
      ApiSuccess<{ analysis: JobAnalysisItem; cached: boolean; mode: string }>
    >(`/jobs/${jobId}/analyze`, { sync });
    return res.data.data;
  },

  reanalyze: async (
    jobId: string,
    sync = true
  ): Promise<{ analysis: JobAnalysisItem; cached: boolean; mode: string }> => {
    const res = await apiClient.post<
      ApiSuccess<{ analysis: JobAnalysisItem; cached: boolean; mode: string }>
    >(`/jobs/${jobId}/analysis/reanalyze`, { sync });
    return res.data.data;
  },

  getLatest: async (
    jobId: string
  ): Promise<{
    job: NonNullable<JobAnalysisItem['job']>;
    analysis: JobAnalysisItem | null;
    stale: boolean;
  }> => {
    const res = await apiClient.get<
      ApiSuccess<{
        job: NonNullable<JobAnalysisItem['job']>;
        analysis: JobAnalysisItem | null;
        stale: boolean;
      }>
    >(`/jobs/${jobId}/analysis`);
    return res.data.data;
  },

  getHistory: async (
    jobId: string
  ): Promise<{
    job: NonNullable<JobAnalysisItem['job']>;
    history: JobAnalysisHistoryItem[];
  }> => {
    const res = await apiClient.get<
      ApiSuccess<{
        job: NonNullable<JobAnalysisItem['job']>;
        history: JobAnalysisHistoryItem[];
      }>
    >(`/jobs/${jobId}/analysis/history`);
    return res.data.data;
  },
};

export const jobMatchingApi = {
  matchJob: async (jobId: string): Promise<JobMatchItem> => {
    const res = await apiClient.post<ApiSuccess<JobMatchItem>>(`/jobs/${jobId}/match`);
    return res.data.data;
  },

  getForJob: async (
    jobId: string
  ): Promise<{ job: { id: string; title: string; companyName: string }; match: JobMatchItem | null }> => {
    const res = await apiClient.get<
      ApiSuccess<{ job: { id: string; title: string; companyName: string }; match: JobMatchItem | null }>
    >(`/jobs/${jobId}/match`);
    return res.data.data;
  },

  list: async (params?: {
    minScore?: number;
    confidence?: string;
    search?: string;
  }): Promise<{ matches: JobMatchItem[]; summary: JobMatchSummaryStats }> => {
    const res = await apiClient.get<
      ApiSuccess<{ matches: JobMatchItem[]; summary: JobMatchSummaryStats }>
    >('/matches', { params });
    return res.data.data;
  },

  runAll: async (): Promise<{
    matchedCount: number;
    skippedWithoutAnalysis: number;
    matches: JobMatchItem[];
  }> => {
    const res = await apiClient.post<
      ApiSuccess<{ matchedCount: number; skippedWithoutAnalysis: number; matches: JobMatchItem[] }>
    >('/matches/run-all');
    return res.data.data;
  },
};

export const resumeGeneratorApi = {
  listTemplates: async (): Promise<ResumeTemplateItem[]> => {
    const res = await apiClient.get<ApiSuccess<{ templates: ResumeTemplateItem[] }>>(
      '/resume-generator/templates'
    );
    return res.data.data.templates;
  },

  generate: async (payload: {
    jobId: string;
    templateKey?: ResumeTemplateKey;
    title?: string;
  }): Promise<GeneratedResumeItem> => {
    const res = await apiClient.post<ApiSuccess<GeneratedResumeItem>>(
      '/resume-generator/generate',
      payload
    );
    return res.data.data;
  },

  list: async (params?: { jobId?: string; search?: string }): Promise<GeneratedResumeItem[]> => {
    const res = await apiClient.get<ApiSuccess<{ resumes: GeneratedResumeItem[] }>>(
      '/generated-resumes',
      { params }
    );
    return res.data.data.resumes;
  },

  getById: async (id: string): Promise<GeneratedResumeItem> => {
    const res = await apiClient.get<ApiSuccess<GeneratedResumeItem>>(`/generated-resumes/${id}`);
    return res.data.data;
  },

  update: async (
    id: string,
    payload: {
      title?: string;
      templateKey?: ResumeTemplateKey;
      content?: ResumeContent;
      note?: string;
    }
  ): Promise<GeneratedResumeItem> => {
    const res = await apiClient.put<ApiSuccess<GeneratedResumeItem>>(
      `/generated-resumes/${id}`,
      payload
    );
    return res.data.data;
  },

  remove: async (id: string): Promise<void> => {
    await apiClient.delete(`/generated-resumes/${id}`);
  },

  getHistory: async (id: string): Promise<GeneratedResumeHistoryItem[]> => {
    const res = await apiClient.get<ApiSuccess<{ history: GeneratedResumeHistoryItem[] }>>(
      `/generated-resumes/${id}/history`
    );
    return res.data.data.history;
  },

  exportPdf: async (id: string): Promise<ResumeExportItem> => {
    const res = await apiClient.post<ApiSuccess<ResumeExportItem>>(
      `/generated-resumes/${id}/export-pdf`
    );
    return res.data.data;
  },

  listExports: async (id: string): Promise<ResumeExportItem[]> => {
    const res = await apiClient.get<ApiSuccess<{ exports: ResumeExportItem[] }>>(
      `/generated-resumes/${id}/exports`
    );
    return res.data.data.exports;
  },

  downloadExportBlob: async (
    id: string,
    exportId: string,
    fallbackName: string
  ): Promise<void> => {
    const res = await apiClient.get<Blob>(
      `/generated-resumes/${id}/exports/${exportId}/download`,
      { responseType: 'blob' }
    );
    const url = URL.createObjectURL(res.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = fallbackName.endsWith('.pdf') ? fallbackName : `${fallbackName}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};

export const observabilityApi = {
  getOverview: async (params?: { workflowType?: AIWorkflowType }): Promise<ObservabilityOverview> => {
    const res = await apiClient.get<ApiSuccess<ObservabilityOverview>>('/observability/overview', {
      params,
    });
    return res.data.data;
  },

  getMetrics: async (params?: { workflowType?: AIWorkflowType }): Promise<ObservabilityMetrics> => {
    const res = await apiClient.get<ApiSuccess<ObservabilityMetrics>>('/observability/metrics', {
      params,
    });
    return res.data.data;
  },

  getWorkflows: async (): Promise<{
    workflows: WorkflowMonitoringItem[];
    errorFrequency: Array<{ category: string; count: number }>;
  }> => {
    const res = await apiClient.get<
      ApiSuccess<{
        workflows: WorkflowMonitoringItem[];
        errorFrequency: Array<{ category: string; count: number }>;
      }>
    >('/observability/workflows');
    return res.data.data;
  },

  getExecutions: async (params?: {
    workflowType?: AIWorkflowType;
    status?: AIExecutionStatus;
    page?: number;
    limit?: number;
  }): Promise<{
    executions: AIExecutionItem[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> => {
    const res = await apiClient.get<
      ApiSuccess<{
        executions: AIExecutionItem[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
      }>
    >('/observability/executions', { params });
    return res.data.data;
  },

  getIntegrationStatus: async (): Promise<LangSmithIntegrationStatus> => {
    const res = await apiClient.get<ApiSuccess<LangSmithIntegrationStatus>>(
      '/observability/integration-status'
    );
    return res.data.data;
  },
};

export const aiEvaluationApi = {
  listDatasets: async (): Promise<AIEvaluationDatasetItem[]> => {
    const res = await apiClient.get<ApiSuccess<{ datasets: AIEvaluationDatasetItem[] }>>(
      '/ai-evaluation/datasets'
    );
    return res.data.data.datasets;
  },

  listRuns: async (): Promise<AIEvaluationRunItem[]> => {
    const res = await apiClient.get<ApiSuccess<{ runs: AIEvaluationRunItem[] }>>(
      '/ai-evaluation/runs'
    );
    return res.data.data.runs;
  },

  run: async (datasetName?: string): Promise<AIEvaluationRunItem[]> => {
    const res = await apiClient.post<ApiSuccess<{ runs: AIEvaluationRunItem[] }>>(
      '/ai-evaluation/run',
      datasetName ? { datasetName } : {}
    );
    return res.data.data.runs;
  },
};
