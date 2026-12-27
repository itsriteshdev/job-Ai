import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { validate } from '../../middleware/validate.middleware';
import { SavedJobsService } from './savedJobs.service';
import { SavedJobsController } from './savedJobs.controller';
import {
  jobIdParamSchema,
  saveJobSchema,
  updateSavedJobSchema,
} from './savedJobs.schema';

export function createSavedJobsRouter(
  prisma: PrismaClient,
  requireAuth: RequestHandler
): Router {
  const router = Router();
  const service = new SavedJobsService(prisma);
  const controller = new SavedJobsController(service);

  router.use(requireAuth);

  router.get('/', asyncHandler(controller.list));
  router.post(
    '/:jobId',
    validate({ params: jobIdParamSchema, body: saveJobSchema }),
    asyncHandler(controller.save)
  );
  router.patch(
    '/:jobId',
    validate({ params: jobIdParamSchema, body: updateSavedJobSchema }),
    asyncHandler(controller.update)
  );
  router.delete(
    '/:jobId',
    validate({ params: jobIdParamSchema }),
    asyncHandler(controller.remove)
  );

  return router;
}
