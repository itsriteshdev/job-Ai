import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { validate } from '../../middleware/validate.middleware';
import { NotificationsService } from './notifications.service';
import { NotificationsController } from './notifications.controller';
import { updateNotificationPreferencesSchema } from './notifications.schema';

export function createNotificationSettingsRouter(
  prisma: PrismaClient,
  requireAuth: RequestHandler
): Router {
  const router = Router();
  const service = new NotificationsService(prisma);
  const controller = new NotificationsController(service);

  router.use(requireAuth);

  router.get('/notifications', asyncHandler(controller.getPreferences));
  router.put(
    '/notifications',
    validate({ body: updateNotificationPreferencesSchema }),
    asyncHandler(controller.updatePreferences)
  );

  return router;
}

export function createNotificationsRouter(
  prisma: PrismaClient,
  requireAuth: RequestHandler
): Router {
  const router = Router();
  const service = new NotificationsService(prisma);
  const controller = new NotificationsController(service);

  router.use(requireAuth);

  router.get('/', asyncHandler(controller.list));

  return router;
}
