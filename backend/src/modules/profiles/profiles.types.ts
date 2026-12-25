export interface CompletionSectionDTO {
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

export interface ProfileCompletionDTO {
  percentage: number;
  completedSections: number;
  totalSections: number;
  sections: CompletionSectionDTO[];
  missingItems: string[];
  // Backward-compatible summary fields for Phase 1 dashboard consumers
  completedCount: number;
  totalCount: number;
  fields: Array<{
    key: 'name' | 'headline' | 'phone' | 'location' | 'bio';
    label: string;
    completed: boolean;
  }>;
}

export interface ProfileDTO {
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
  completion: ProfileCompletionDTO;
  updatedAt: Date;
}
