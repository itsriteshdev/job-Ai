import type { PrismaClient, SkillCategory } from '@prisma/client';
import { ApiError } from '../../utils/apiError';
import type { CreateSkillInput, UpdateSkillInput } from './skills.schema';

export function normalizeSkillName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function mapCandidateSkill(row: {
  id: string;
  skillId: string;
  category: SkillCategory;
  level: string;
  yearsExperience: number | null;
  isVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
  skill: { displayName: string; name: string };
}) {
  return {
    id: row.id,
    skillId: row.skillId,
    name: row.skill.displayName,
    normalizedName: row.skill.name,
    category: row.category,
    level: row.level,
    yearsExperience: row.yearsExperience,
    isVerified: row.isVerified,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class SkillsService {
  constructor(private readonly prisma: PrismaClient) {}

  async list(
    userId: string,
    tenantId: string,
    filters?: { search?: string; category?: SkillCategory }
  ) {
    const records = await this.prisma.candidateSkill.findMany({
      where: {
        userId,
        tenantId,
        ...(filters?.category ? { category: filters.category } : {}),
      },
      include: {
        skill: {
          select: { name: true, displayName: true },
        },
      },
      orderBy: [{ category: 'asc' }, { createdAt: 'desc' }],
    });

    const mapped = records.map(mapCandidateSkill);
    if (filters?.search && filters.search.trim().length > 0) {
      const q = normalizeSkillName(filters.search);
      return mapped.filter((s) => s.normalizedName.includes(q));
    }

    return mapped;
  }

  async create(userId: string, tenantId: string, input: CreateSkillInput) {
    const normalized = normalizeSkillName(input.name);
    const displayName = input.name.trim().replace(/\s+/g, ' ');

    const skill = await this.prisma.skill.upsert({
      where: { name: normalized },
      create: {
        name: normalized,
        displayName,
        category: input.category,
      },
      update: {},
      select: { id: true, name: true, displayName: true },
    });

    const duplicate = await this.prisma.candidateSkill.findUnique({
      where: {
        userId_tenantId_skillId: {
          userId,
          tenantId,
          skillId: skill.id,
        },
      },
      select: { id: true },
    });

    if (duplicate) {
      throw ApiError.conflict(
        `"${skill.displayName}" is already in your skills list.`,
        'DUPLICATE_SKILL'
      );
    }

    const created = await this.prisma.candidateSkill.create({
      data: {
        userId,
        tenantId,
        skillId: skill.id,
        category: input.category,
        level: input.level,
        yearsExperience: input.yearsExperience ?? null,
        isVerified: input.isVerified,
      },
      include: {
        skill: { select: { name: true, displayName: true } },
      },
    });

    return mapCandidateSkill(created);
  }

  async update(id: string, userId: string, tenantId: string, input: UpdateSkillInput) {
    const existing = await this.prisma.candidateSkill.findFirst({
      where: { id, userId, tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw ApiError.notFound('Skill record not found.');
    }

    const updated = await this.prisma.candidateSkill.update({
      where: { id },
      data: {
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.level !== undefined ? { level: input.level } : {}),
        ...(input.yearsExperience !== undefined
          ? { yearsExperience: input.yearsExperience }
          : {}),
        ...(input.isVerified !== undefined ? { isVerified: input.isVerified } : {}),
      },
      include: {
        skill: { select: { name: true, displayName: true } },
      },
    });

    return mapCandidateSkill(updated);
  }

  async remove(id: string, userId: string, tenantId: string) {
    const existing = await this.prisma.candidateSkill.findFirst({
      where: { id, userId, tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw ApiError.notFound('Skill record not found.');
    }

    await this.prisma.candidateSkill.delete({ where: { id } });
  }
}
