import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { validate } from '../../middleware/validate.middleware';
import { uuidParamSchema } from '../../utils/validation';
import { EducationService } from './education.service';
import { EducationController } from './education.controller';
import { createEducationSchema, updateEducationSchema } from './education.schema';

export function createEducationRouter(
  prisma: PrismaClient,
  requireAuth: RequestHandler
): Router {
  const router = Router();
  const service = new EducationService(prisma);
  const controller = new EducationController(service);

  router.use(requireAuth);

  router.get('/', asyncHandler(controller.list));
  router.post('/', validate({ body: createEducationSchema }), asyncHandler(controller.create));
  router.put(
    '/:id',
    validate({ params: uuidParamSchema, body: updateEducationSchema }),
    asyncHandler(controller.update)
  );
  router.delete('/:id', validate({ params: uuidParamSchema }), asyncHandler(controller.remove));

  return router;
}
