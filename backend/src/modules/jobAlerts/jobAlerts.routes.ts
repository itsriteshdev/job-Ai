import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { validate } from '../../middleware/validate.middleware';
import { uuidParamSchema } from '../../utils/validation';
import { JobAlertsService } from './jobAlerts.service';
import { JobAlertsController } from './jobAlerts.controller';
import { createJobAlertSchema, updateJobAlertSchema } from './jobAlerts.schema';

export function createJobAlertsRouter(
  prisma: PrismaClient,
  requireAuth: RequestHandler
): Router {
  const router = Router();
  const service = new JobAlertsService(prisma);
  const controller = new JobAlertsController(service);

  router.use(requireAuth);

  router.get('/', asyncHandler(controller.list));
  router.get('/notifications', asyncHandler(controller.listNotifications));
  router.patch(
    '/notifications/:id/read',
    validate({ params: uuidParamSchema }),
    asyncHandler(controller.markRead)
  );
  router.post('/', validate({ body: createJobAlertSchema }), asyncHandler(controller.create));
  router.put(
    '/:id',
    validate({ params: uuidParamSchema, body: updateJobAlertSchema }),
    asyncHandler(controller.update)
  );
  router.patch(
    '/:id/toggle',
    validate({ params: uuidParamSchema }),
    asyncHandler(controller.toggle)
  );
  router.delete('/:id', validate({ params: uuidParamSchema }), asyncHandler(controller.remove));

  return router;
}
