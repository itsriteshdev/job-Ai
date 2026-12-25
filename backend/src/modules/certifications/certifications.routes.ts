import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { validate } from '../../middleware/validate.middleware';
import { uuidParamSchema } from '../../utils/validation';
import { CertificationsService } from './certifications.service';
import { CertificationsController } from './certifications.controller';
import {
  createCertificationSchema,
  updateCertificationSchema,
} from './certifications.schema';

export function createCertificationsRouter(
  prisma: PrismaClient,
  requireAuth: RequestHandler
): Router {
  const router = Router();
  const service = new CertificationsService(prisma);
  const controller = new CertificationsController(service);

  router.use(requireAuth);

  router.get('/', asyncHandler(controller.list));
  router.post(
    '/',
    validate({ body: createCertificationSchema }),
    asyncHandler(controller.create)
  );
  router.put(
    '/:id',
    validate({ params: uuidParamSchema, body: updateCertificationSchema }),
    asyncHandler(controller.update)
  );
  router.delete('/:id', validate({ params: uuidParamSchema }), asyncHandler(controller.remove));

  return router;
}
