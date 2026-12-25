import type { NextFunction, Request, Response } from 'express';
import type { PrismaClient } from '@prisma/client';
import { ApiError } from '../utils/apiError';
import { verifyAccessToken } from '../utils/jwt';
import { asyncHandler } from '../utils/asyncHandler';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createAuthMiddleware(prisma: PrismaClient) {
  return asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw ApiError.unauthorized('Missing or malformed Authorization header', 'MISSING_TOKEN');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw ApiError.unauthorized('Missing access token', 'MISSING_TOKEN');
    }

    const payload = verifyAccessToken(token);

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, name: true, email: true },
    });

    if (!user) {
      throw ApiError.unauthorized('Account no longer exists', 'USER_NOT_FOUND');
    }

    // Never trust a client-supplied X-Tenant-Id blindly: verify membership on every request.
    const requestedTenantHeader = req.headers['x-tenant-id'];
    const requestedTenantId =
      typeof requestedTenantHeader === 'string' && requestedTenantHeader.trim().length > 0
        ? requestedTenantHeader.trim()
        : payload.tid;

    if (!UUID_REGEX.test(requestedTenantId)) {
      throw ApiError.badRequest('Invalid tenant identifier format', undefined, 'INVALID_TENANT_ID');
    }

    const membership = await prisma.tenantMember.findUnique({
      where: {
        userId_tenantId: {
          userId: user.id,
          tenantId: requestedTenantId,
        },
      },
      include: {
        tenant: {
          select: {
            id: true,
            name: true,
            slug: true,
            isPersonal: true,
          },
        },
      },
    });

    if (!membership) {
      throw ApiError.forbidden(
        'Access denied: you are not a member of the requested workspace',
        'TENANT_ACCESS_DENIED'
      );
    }

    req.user = user;
    req.tenant = {
      id: membership.tenant.id,
      name: membership.tenant.name,
      slug: membership.tenant.slug,
      isPersonal: membership.tenant.isPersonal,
      role: membership.role,
    };

    next();
  });
}
