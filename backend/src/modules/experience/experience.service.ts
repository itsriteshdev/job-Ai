import type { PrismaClient } from '@prisma/client';
import { ApiError } from '../../utils/apiError';
import type { CreateExperienceInput, UpdateExperienceInput } from './experience.schema';

export class ExperienceService {
  constructor(private readonly prisma: PrismaClient) {}

  async list(userId: string, tenantId: string) {
    return this.prisma.experience.findMany({
      where: { userId, tenantId },
      orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async create(userId: string, tenantId: string, input: CreateExperienceInput) {
    return this.prisma.experience.create({
      data: {
        userId,
        tenantId,
        company: input.company,
        jobTitle: input.jobTitle,
        employmentType: input.employmentType,
        location: input.location ?? null,
        startDate: input.startDate,
        endDate: input.isCurrent ? null : (input.endDate as Date | null) ?? null,
        isCurrent: input.isCurrent,
        responsibilities: input.responsibilities,
        achievements: input.achievements,
        technologies: input.technologies,
      },
    });
  }

  async update(id: string, userId: string, tenantId: string, input: UpdateExperienceInput) {
    const existing = await this.prisma.experience.findFirst({
      where: { id, userId, tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw ApiError.notFound('Experience record not found.');
    }

    return this.prisma.experience.update({
      where: { id },
      data: {
        company: input.company,
        jobTitle: input.jobTitle,
        employmentType: input.employmentType,
        location: input.location ?? null,
        startDate: input.startDate,
        endDate: input.isCurrent ? null : (input.endDate as Date | null) ?? null,
        isCurrent: input.isCurrent,
        responsibilities: input.responsibilities,
        achievements: input.achievements,
        technologies: input.technologies,
      },
    });
  }

  async remove(id: string, userId: string, tenantId: string) {
    const existing = await this.prisma.experience.findFirst({
      where: { id, userId, tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw ApiError.notFound('Experience record not found.');
    }

    await this.prisma.experience.delete({ where: { id } });
  }
}
