import type { PrismaClient } from '@prisma/client';
import { ApiError } from '../../utils/apiError';
import type { CreateJobAlertInput, UpdateJobAlertInput } from './jobAlerts.schema';

export class JobAlertsService {
  constructor(private readonly prisma: PrismaClient) {}

  async list(userId: string, tenantId: string) {
    return this.prisma.jobAlert.findMany({
      where: { userId, tenantId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(userId: string, tenantId: string, input: CreateJobAlertInput) {
    return this.prisma.jobAlert.create({
      data: {
        userId,
        tenantId,
        alertName: input.alertName,
        keywords: input.keywords,
        locations: input.locations,
        employmentTypes: input.employmentTypes,
        experienceLevel: input.experienceLevel ?? null,
        remotePreference: input.remotePreference ?? null,
        frequency: input.frequency,
        isActive: input.isActive,
      },
    });
  }

  async update(id: string, userId: string, tenantId: string, input: UpdateJobAlertInput) {
    const existing = await this.prisma.jobAlert.findFirst({
      where: { id, userId, tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw ApiError.notFound('Job alert not found.');
    }

    return this.prisma.jobAlert.update({
      where: { id },
      data: {
        alertName: input.alertName,
        keywords: input.keywords,
        locations: input.locations,
        employmentTypes: input.employmentTypes,
        experienceLevel: input.experienceLevel ?? null,
        remotePreference: input.remotePreference ?? null,
        frequency: input.frequency,
        isActive: input.isActive,
      },
    });
  }

  async toggle(id: string, userId: string, tenantId: string) {
    const existing = await this.prisma.jobAlert.findFirst({
      where: { id, userId, tenantId },
      select: { id: true, isActive: true },
    });
    if (!existing) {
      throw ApiError.notFound('Job alert not found.');
    }

    return this.prisma.jobAlert.update({
      where: { id },
      data: { isActive: !existing.isActive },
    });
  }

  async remove(id: string, userId: string, tenantId: string) {
    const existing = await this.prisma.jobAlert.findFirst({
      where: { id, userId, tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw ApiError.notFound('Job alert not found.');
    }

    await this.prisma.jobAlert.delete({ where: { id } });
  }

  async listJobNotifications(userId: string, tenantId: string) {
    return this.prisma.jobNotification.findMany({
      where: { userId, tenantId },
      include: { job: true },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
  }

  async markNotificationRead(id: string, userId: string, tenantId: string) {
    const existing = await this.prisma.jobNotification.findFirst({
      where: { id, userId, tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw ApiError.notFound('Job notification not found.');
    }
    return this.prisma.jobNotification.update({
      where: { id },
      data: { isRead: true },
    });
  }
}
