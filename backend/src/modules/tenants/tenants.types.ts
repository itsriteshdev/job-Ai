import type { TenantRole } from '@prisma/client';

export interface TenantDTO {
  id: string;
  name: string;
  slug: string;
  isPersonal: boolean;
  role: TenantRole;
  memberCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface TenantMemberDTO {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: TenantRole;
  joinedAt: Date;
}
