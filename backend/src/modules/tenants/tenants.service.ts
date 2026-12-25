import type { PrismaClient, TenantRole } from '@prisma/client';
import { ApiError } from '../../utils/apiError';
import type { TenantDTO, TenantMemberDTO } from './tenants.types';
import type { UpdateTenantNameInput } from './tenants.schema';

export class TenantsService {
  constructor(private readonly prisma: PrismaClient) {}

  async getCurrentTenant(tenantId: string, userRole: TenantRole): Promise<TenantDTO> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      include: {
        _count: {
          select: { members: true },
        },
      },
    });

    if (!tenant) {
      throw ApiError.notFound('Workspace not found.');
    }

    return {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      isPersonal: tenant.isPersonal,
      role: userRole,
      memberCount: tenant._count.members,
      createdAt: tenant.createdAt,
      updatedAt: tenant.updatedAt,
    };
  }

  async getTenantMembers(tenantId: string): Promise<TenantMemberDTO[]> {
    const members = await this.prisma.tenantMember.findMany({
      where: { tenantId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return members.map((member) => ({
      id: member.id,
      userId: member.user.id,
      name: member.user.name,
      email: member.user.email,
      role: member.role,
      joinedAt: member.createdAt,
    }));
  }

  async updateTenantName(
    tenantId: string,
    userRole: TenantRole,
    input: UpdateTenantNameInput
  ): Promise<TenantDTO> {
    const updated = await this.prisma.tenant.update({
      where: { id: tenantId },
      data: { name: input.name },
      include: {
        _count: {
          select: { members: true },
        },
      },
    });

    return {
      id: updated.id,
      name: updated.name,
      slug: updated.slug,
      isPersonal: updated.isPersonal,
      role: userRole,
      memberCount: updated._count.members,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    };
  }
}
