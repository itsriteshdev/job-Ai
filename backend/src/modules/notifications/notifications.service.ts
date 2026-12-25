import type { PrismaClient } from '@prisma/client';
import type {
  NotificationItemDTO,
  NotificationPreferenceDTO,
} from './notifications.types';
import type { UpdateNotificationPreferencesInput } from './notifications.schema';

export class NotificationsService {
  constructor(private readonly prisma: PrismaClient) {}

  async getPreferences(userId: string): Promise<NotificationPreferenceDTO> {
    const existing = await this.prisma.notificationPreference.findUnique({
      where: { userId },
      select: {
        emailEnabled: true,
        inAppEnabled: true,
        browserEnabled: true,
        jobMatchAlerts: true,
        applicationUpdates: true,
        weeklyDigest: true,
        updatedAt: true,
      },
    });

    if (existing) {
      return existing;
    }

    return this.prisma.notificationPreference.create({
      data: { userId },
      select: {
        emailEnabled: true,
        inAppEnabled: true,
        browserEnabled: true,
        jobMatchAlerts: true,
        applicationUpdates: true,
        weeklyDigest: true,
        updatedAt: true,
      },
    });
  }

  async updatePreferences(
    userId: string,
    input: UpdateNotificationPreferencesInput
  ): Promise<NotificationPreferenceDTO> {
    return this.prisma.notificationPreference.upsert({
      where: { userId },
      create: {
        userId,
        emailEnabled: input.emailEnabled,
        inAppEnabled: input.inAppEnabled,
        browserEnabled: input.browserEnabled,
        jobMatchAlerts: input.jobMatchAlerts ?? true,
        applicationUpdates: input.applicationUpdates ?? true,
        weeklyDigest: input.weeklyDigest ?? false,
      },
      update: {
        emailEnabled: input.emailEnabled,
        inAppEnabled: input.inAppEnabled,
        browserEnabled: input.browserEnabled,
        ...(input.jobMatchAlerts !== undefined
          ? { jobMatchAlerts: input.jobMatchAlerts }
          : {}),
        ...(input.applicationUpdates !== undefined
          ? { applicationUpdates: input.applicationUpdates }
          : {}),
        ...(input.weeklyDigest !== undefined
          ? { weeklyDigest: input.weeklyDigest }
          : {}),
      },
      select: {
        emailEnabled: true,
        inAppEnabled: true,
        browserEnabled: true,
        jobMatchAlerts: true,
        applicationUpdates: true,
        weeklyDigest: true,
        updatedAt: true,
      },
    });
  }

  async listNotifications(
    tenantId: string,
    userId: string,
    limit = 20
  ): Promise<{ notifications: NotificationItemDTO[]; unreadCount: number }> {
    const [notifications, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: { tenantId, userId },
        orderBy: { createdAt: 'desc' },
        take: Math.min(Math.max(limit, 1), 100),
        select: {
          id: true,
          title: true,
          message: true,
          type: true,
          readAt: true,
          createdAt: true,
        },
      }),
      this.prisma.notification.count({
        where: { tenantId, userId, readAt: null },
      }),
    ]);

    return { notifications, unreadCount };
  }
}
