import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { validate } from '../../middleware/validate.middleware';
import { ProfilesService } from './profiles.service';
import { ProfilesController } from './profiles.controller';
import { updateProfileSchema } from './profiles.schema';

export function createProfilesRouter(
  prisma: PrismaClient,
  requireAuth: RequestHandler
): Router {
  const router = Router();
  const service = new ProfilesService(prisma);
  const controller = new ProfilesController(service);

  router.use(requireAuth);

  router.get('/', asyncHandler(controller.getProfile));
  router.put('/', validate({ body: updateProfileSchema }), asyncHandler(controller.updateProfile));
  router.get('/completion', asyncHandler(controller.getCompletion));

  return router;
}
