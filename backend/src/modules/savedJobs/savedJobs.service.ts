import type { PrismaClient } from '@prisma/client';
import { ApiError } from '../../utils/apiError';
import type { SaveJobInput, UpdateSavedJobInput } from './savedJobs.schema';

export class SavedJobsService {
  constructor(private readonly prisma: PrismaClient) {}

  async list(userId: string, tenantId: string) {
    return this.prisma.savedJob.findMany({
      where: { userId, tenantId },
      include: { job: true },
      orderBy: { savedAt: 'desc' },
    });
  }

  async save(userId: string, tenantId: string, jobId: string, input: SaveJobInput) {
    const job = await this.prisma.job.findFirst({
      where: {
        id: jobId,
        OR: [{ tenantId }, { isGlobal: true }],
      },
      select: { id: true },
    });
    if (!job) {
      throw ApiError.notFound('Job not found.');
    }

    return this.prisma.savedJob.upsert({
      where: { userId_tenantId_jobId: { userId, tenantId, jobId } },
      create: {
        userId,
        tenantId,
        jobId,
        notes: input.notes ?? null,
        status: input.status ?? 'SAVED',
      },
      update: {
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
      include: { job: true },
    });
  }

  async update(userId: string, tenantId: string, jobId: string, input: UpdateSavedJobInput) {
    const existing = await this.prisma.savedJob.findUnique({
      where: { userId_tenantId_jobId: { userId, tenantId, jobId } },
      select: { id: true },
    });
    if (!existing) {
      throw ApiError.notFound('Saved job not found.');
    }

    return this.prisma.savedJob.update({
      where: { id: existing.id },
      data: {
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
      include: { job: true },
    });
  }

  async remove(userId: string, tenantId: string, jobId: string) {
    const existing = await this.prisma.savedJob.findUnique({
      where: { userId_tenantId_jobId: { userId, tenantId, jobId } },
      select: { id: true },
    });
    if (!existing) {
      throw ApiError.notFound('Saved job not found.');
    }

    await this.prisma.savedJob.delete({ where: { id: existing.id } });
  }
}
