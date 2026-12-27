import type { TenantRole } from '@prisma/client';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
}

export interface ActiveTenant {
  id: string;
  name: string;
  slug: string;
  isPersonal: boolean;
  role: TenantRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      tenant?: ActiveTenant;
      requestId?: string;
      validatedQuery?: Record<string, unknown>;
    }
  }
}

export {};
