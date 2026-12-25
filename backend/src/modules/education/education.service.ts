import type { PrismaClient } from '@prisma/client';
import { ApiError } from '../../utils/apiError';
import type { CreateEducationInput, UpdateEducationInput } from './education.schema';

export class EducationService {
  constructor(private readonly prisma: PrismaClient) {}

  async list(userId: string, tenantId: string) {
    return this.prisma.education.findMany({
      where: { userId, tenantId },
      orderBy: [{ isCurrent: 'desc' }, { startYear: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async create(userId: string, tenantId: string, input: CreateEducationInput) {
    return this.prisma.education.create({
      data: {
        userId,
        tenantId,
        institution: input.institution,
        degree: input.degree,
        specialization: input.specialization ?? null,
        startYear: input.startYear,
        endYear: input.isCurrent ? null : input.endYear ?? null,
        isCurrent: input.isCurrent,
        grade: input.grade ?? null,
        description: input.description ?? null,
      },
    });
  }

  async update(id: string, userId: string, tenantId: string, input: UpdateEducationInput) {
    const existing = await this.prisma.education.findFirst({
      where: { id, userId, tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw ApiError.notFound('Education record not found.');
    }

    return this.prisma.education.update({
      where: { id },
      data: {
        institution: input.institution,
        degree: input.degree,
        specialization: input.specialization ?? null,
        startYear: input.startYear,
        endYear: input.isCurrent ? null : input.endYear ?? null,
        isCurrent: input.isCurrent,
        grade: input.grade ?? null,
        description: input.description ?? null,
      },
    });
  }

  async remove(id: string, userId: string, tenantId: string) {
    const existing = await this.prisma.education.findFirst({
      where: { id, userId, tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw ApiError.notFound('Education record not found.');
    }

    await this.prisma.education.delete({ where: { id } });
  }
}
