import type { NotificationType } from '@prisma/client';

export interface NotificationPreferenceDTO {
  emailEnabled: boolean;
  inAppEnabled: boolean;
  browserEnabled: boolean;
  jobMatchAlerts: boolean;
  applicationUpdates: boolean;
  weeklyDigest: boolean;
  updatedAt: Date;
}

export interface NotificationItemDTO {
  id: string;
  title: string;
  message: string;
  type: NotificationType;
  readAt: Date | null;
  createdAt: Date;
}
