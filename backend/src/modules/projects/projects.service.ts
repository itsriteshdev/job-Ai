import type { PrismaClient } from '@prisma/client';
import { ApiError } from '../../utils/apiError';
import type {
  CreateProjectInput,
  ReorderProjectsInput,
  UpdateProjectInput,
} from './projects.schema';

export class ProjectsService {
  constructor(private readonly prisma: PrismaClient) {}

  async list(userId: string, tenantId: string) {
    return this.prisma.project.findMany({
      where: { userId, tenantId },
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async create(userId: string, tenantId: string, input: CreateProjectInput) {
    const count = await this.prisma.project.count({ where: { userId, tenantId } });
    return this.prisma.project.create({
      data: {
        userId,
        tenantId,
        name: input.name,
        description: input.description,
        technologies: input.technologies,
        githubUrl: input.githubUrl ?? null,
        liveUrl: input.liveUrl ?? null,
        startDate: (input.startDate as Date | null) ?? null,
        endDate: (input.endDate as Date | null) ?? null,
        role: input.role ?? null,
        achievements: input.achievements,
        displayOrder: input.displayOrder ?? count,
      },
    });
  }

  async update(id: string, userId: string, tenantId: string, input: UpdateProjectInput) {
    const existing = await this.prisma.project.findFirst({
      where: { id, userId, tenantId },
      select: { id: true, displayOrder: true },
    });
    if (!existing) {
      throw ApiError.notFound('Project not found.');
    }

    return this.prisma.project.update({
      where: { id },
      data: {
        name: input.name,
        description: input.description,
        technologies: input.technologies,
        githubUrl: input.githubUrl ?? null,
        liveUrl: input.liveUrl ?? null,
        startDate: (input.startDate as Date | null) ?? null,
        endDate: (input.endDate as Date | null) ?? null,
        role: input.role ?? null,
        achievements: input.achievements,
        displayOrder: input.displayOrder ?? existing.displayOrder,
      },
    });
  }

  async reorder(userId: string, tenantId: string, input: ReorderProjectsInput) {
    const owned = await this.prisma.project.findMany({
      where: { userId, tenantId },
      select: { id: true },
    });
    const ownedIds = new Set(owned.map((p) => p.id));

    for (const id of input.orderedIds) {
      if (!ownedIds.has(id)) {
        throw ApiError.forbidden('Cannot reorder projects outside your account.');
      }
    }

    await this.prisma.$transaction(
      input.orderedIds.map((id, index) =>
        this.prisma.project.update({
          where: { id },
          data: { displayOrder: index },
        })
      )
    );

    return this.list(userId, tenantId);
  }

  async remove(id: string, userId: string, tenantId: string) {
    const existing = await this.prisma.project.findFirst({
      where: { id, userId, tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw ApiError.notFound('Project not found.');
    }

    await this.prisma.project.delete({ where: { id } });
  }
}
