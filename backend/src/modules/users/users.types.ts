import type { ProfileVisibility } from '@prisma/client';

export interface PrivacySettingsDTO {
  profileVisibility: ProfileVisibility;
  allowAnalytics: boolean;
  updatedAt: Date;
}

export interface UserSummaryDTO {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
  updatedAt: Date;
}
