import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { PrismaClient } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { validate } from '../../middleware/validate.middleware';
import { requireObservabilityAdmin } from '../observability/observability.middleware';
import { AiEvaluationService } from './evaluation.service';
import { AiEvaluationController } from './evaluation.controller';

const runIdParamSchema = z.object({
  id: z.string().uuid('Invalid evaluation run ID format'),
});

const runBodySchema = z.object({
  datasetName: z.string().trim().max(120).optional(),
});

export function createAiEvaluationRouter(
  prisma: PrismaClient,
  requireAuth: RequestHandler
): Router {
  const router = Router();
  const service = new AiEvaluationService(prisma);
  const controller = new AiEvaluationController(service);

  router.use(requireAuth, requireObservabilityAdmin);

  router.get('/datasets', controller.listDatasets);
  router.get('/runs', asyncHandler(controller.listRuns));
  router.get('/runs/:id', validate({ params: runIdParamSchema }), asyncHandler(controller.getRunById));
  router.post('/run', validate({ body: runBodySchema }), asyncHandler(controller.run));

  return router;
}
