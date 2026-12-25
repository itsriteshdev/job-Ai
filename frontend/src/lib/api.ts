import { apiClient } from '@/lib/apiClient';
import type {
  ApiSuccess,
  AuthSessionPayload,
  CandidateSkillItem,
  CertificationItem,
  DashboardOverview,
  EducationItem,
  EmploymentType,
  ExperienceItem,
  MePayload,
  NotificationItem,
  NotificationPreferences,
  PrivacySettings,
  ProfileCompletion,
  ProjectItem,
  ResumeExtractionResponse,
  ResumeItem,
  SkillCategory,
  SkillLevel,
  TenantDetail,
  TenantMember,
  UserProfile,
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
