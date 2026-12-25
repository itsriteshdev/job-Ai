import type { TenantRole } from '@prisma/client';

export interface AuthUserDTO {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
}

export interface AuthTenantDTO {
  id: string;
  name: string;
  slug: string;
  isPersonal: boolean;
  role: TenantRole;
}

export interface AuthSessionResult {
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
  rememberMe: boolean;
  csrfToken: string;
  user: AuthUserDTO;
  tenant: AuthTenantDTO;
}

export interface RefreshTokenMetadata {
  userAgent?: string;
  ipAddress?: string;
}

export interface CurrentUserResponse {
  user: AuthUserDTO;
  tenant: AuthTenantDTO;
  workspaces: AuthTenantDTO[];
}
