import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { PrismaClient } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { validate } from '../../middleware/validate.middleware';
import { jobIdParamSchema } from '../job-analysis/jobAnalysis.schema';
import { JobMatchingService, type JobMatchingServiceDeps } from './jobMatching.service';
import { JobMatchingController } from './jobMatching.controller';

const matchIdParamSchema = z.object({
  matchId: z.string().uuid('Invalid match identifier format'),
});

export function createJobMatchingJobRoutes(
  prisma: PrismaClient,
  requireAuth: RequestHandler,
  deps?: JobMatchingServiceDeps
): Router {
  const router = Router();
  const service = new JobMatchingService(prisma, deps);
  const controller = new JobMatchingController(service);

  router.use(requireAuth);

  router.post(
    '/:jobId/match',
    validate({ params: jobIdParamSchema }),
    asyncHandler(controller.matchJob)
  );
  router.get(
    '/:jobId/match',
    validate({ params: jobIdParamSchema }),
    asyncHandler(controller.getMatchForJob)
  );

  return router;
}

export function createMatchesStandaloneRoutes(
  prisma: PrismaClient,
  requireAuth: RequestHandler,
  deps?: JobMatchingServiceDeps
): Router {
  const router = Router();
  const service = new JobMatchingService(prisma, deps);
  const controller = new JobMatchingController(service);

  router.use(requireAuth);

  router.get('/', asyncHandler(controller.list));
  router.post('/run-all', asyncHandler(controller.matchAll));
  router.get('/taxonomy', asyncHandler(controller.getTaxonomy));
  router.get(
    '/:matchId',
    validate({ params: matchIdParamSchema }),
    asyncHandler(controller.getById)
  );

  return router;
}
