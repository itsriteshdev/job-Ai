import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { validate } from '../../middleware/validate.middleware';
import { requireTenantRole } from '../../middleware/tenant.middleware';
import { TenantsService } from './tenants.service';
import { TenantsController } from './tenants.controller';
import { updateTenantNameSchema } from './tenants.schema';

export function createTenantsRouter(
  prisma: PrismaClient,
  requireAuth: RequestHandler
): Router {
  const router = Router();
  const service = new TenantsService(prisma);
  const controller = new TenantsController(service);

  router.use(requireAuth);

  router.get('/current', asyncHandler(controller.getCurrent));
  router.put(
    '/current',
    requireTenantRole('OWNER', 'ADMIN'),
    validate({ body: updateTenantNameSchema }),
    asyncHandler(controller.updateCurrent)
  );
  router.get('/members', asyncHandler(controller.getMembers));

  return router;
}
