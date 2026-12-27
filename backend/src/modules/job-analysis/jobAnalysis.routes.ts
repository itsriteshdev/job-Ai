import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { validate } from '../../middleware/validate.middleware';
import { createJobAnalysisRateLimiter } from '../../middleware/rateLimit.middleware';
import { JobAnalysisService, type JobAnalysisServiceDeps } from './jobAnalysis.service';
import { JobAnalysisController } from './jobAnalysis.controller';
import {
  analysisIdParamSchema,
  analyzeJobBodySchema,
  jobIdParamSchema,
} from './jobAnalysis.schema';

export function createJobAnalysisJobRoutes(
  prisma: PrismaClient,
  requireAuth: RequestHandler,
  deps?: JobAnalysisServiceDeps
): Router {
  const router = Router();
  const service = new JobAnalysisService(prisma, deps);
  const controller = new JobAnalysisController(service);
  const rateLimiter = createJobAnalysisRateLimiter();

  router.use(requireAuth);

  router.post(
    '/:jobId/analyze',
    rateLimiter,
    validate({ params: jobIdParamSchema, body: analyzeJobBodySchema }),
    asyncHandler(controller.analyze)
  );
  router.get(
    '/:jobId/analysis',
    validate({ params: jobIdParamSchema }),
    asyncHandler(controller.getLatest)
  );
  router.get(
    '/:jobId/analysis/history',
    validate({ params: jobIdParamSchema }),
    asyncHandler(controller.getHistory)
  );
  router.post(
    '/:jobId/analysis/reanalyze',
    rateLimiter,
    validate({ params: jobIdParamSchema, body: analyzeJobBodySchema }),
    asyncHandler(controller.reanalyze)
  );

  return router;
}

export function createJobAnalysisStandaloneRoutes(
  prisma: PrismaClient,
  requireAuth: RequestHandler,
  deps?: JobAnalysisServiceDeps
): Router {
  const router = Router();
  const service = new JobAnalysisService(prisma, deps);
  const controller = new JobAnalysisController(service);

  router.use(requireAuth);

  router.get(
    '/:analysisId',
    validate({ params: analysisIdParamSchema }),
    asyncHandler(controller.getById)
  );

  return router;
}
