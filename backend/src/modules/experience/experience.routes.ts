import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { validate } from '../../middleware/validate.middleware';
import { uuidParamSchema } from '../../utils/validation';
import { ExperienceService } from './experience.service';
import { ExperienceController } from './experience.controller';
import { createExperienceSchema, updateExperienceSchema } from './experience.schema';

export function createExperienceRouter(
  prisma: PrismaClient,
  requireAuth: RequestHandler
): Router {
  const router = Router();
  const service = new ExperienceService(prisma);
  const controller = new ExperienceController(service);

  router.use(requireAuth);

  router.get('/', asyncHandler(controller.list));
  router.post('/', validate({ body: createExperienceSchema }), asyncHandler(controller.create));
  router.put(
    '/:id',
    validate({ params: uuidParamSchema, body: updateExperienceSchema }),
    asyncHandler(controller.update)
  );
  router.delete('/:id', validate({ params: uuidParamSchema }), asyncHandler(controller.remove));

  return router;
}
