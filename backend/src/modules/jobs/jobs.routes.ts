import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { validate } from '../../middleware/validate.middleware';
import { uuidParamSchema } from '../../utils/validation';
import type { UrlSubmissionResult } from '../../services/jobSources/urlSubmitter.service';
import { JobsService } from './jobs.service';
import { JobsController } from './jobs.controller';
import {
  listJobsQuerySchema,
  manualJobSchema,
  submitJobUrlSchema,
} from './jobs.schema';

export function createJobsRouter(
  prisma: PrismaClient,
  requireAuth: RequestHandler,
  deps?: { urlInspector?: (url: string) => Promise<UrlSubmissionResult> }
): Router {
  const router = Router();
  const service = new JobsService(prisma, deps?.urlInspector);
  const controller = new JobsController(service);

  router.use(requireAuth);

  router.get('/', validate({ query: listJobsQuerySchema }), asyncHandler(controller.list));
  router.post('/manual', validate({ body: manualJobSchema }), asyncHandler(controller.createManual));
  router.post('/submit-url', validate({ body: submitJobUrlSchema }), asyncHandler(controller.submitUrl));
  router.get('/:id', validate({ params: uuidParamSchema }), asyncHandler(controller.getById));

  return router;
}
