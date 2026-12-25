import type { NextFunction, Request, Response } from 'express';
import type { TenantRole } from '@prisma/client';
import { ApiError } from '../utils/apiError';

export function requireTenantRole(...allowedRoles: TenantRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.tenant) {
      next(ApiError.unauthorized('Workspace context is missing', 'MISSING_TENANT_CONTEXT'));
      return;
    }

    if (!allowedRoles.includes(req.tenant.role)) {
      next(
        ApiError.forbidden(
          `This action requires one of the following workspace roles: ${allowedRoles.join(', ')}`,
          'INSUFFICIENT_TENANT_ROLE'
        )
      );
      return;
    }

    next();
  };
}
