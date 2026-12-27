import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { validate } from '../../middleware/validate.middleware';
import { requireObservabilityAdmin } from './observability.middleware';
import {
  executionIdParamSchema,
  listExecutionsQuerySchema,
  observabilityDateRangeQuerySchema,
} from './observability.schema';
import { ObservabilityService } from './observability.service';
import { ObservabilityController } from './observability.controller';

export function createObservabilityRouter(
  prisma: PrismaClient,
  requireAuth: RequestHandler
): Router {
  const router = Router();
  const service = new ObservabilityService(prisma);
  const controller = new ObservabilityController(service);

  router.use(requireAuth, requireObservabilityAdmin);

  router.get(
    '/overview',
    validate({ query: observabilityDateRangeQuerySchema }),
    asyncHandler(controller.overview)
  );
  router.get(
    '/metrics',
    validate({ query: observabilityDateRangeQuerySchema }),
    asyncHandler(controller.metrics)
  );
  router.get('/workflows', asyncHandler(controller.workflows));
  router.get(
    '/executions',
    validate({ query: listExecutionsQuerySchema }),
    asyncHandler(controller.executions)
  );
  router.get(
    '/executions/:id',
    validate({ params: executionIdParamSchema }),
    asyncHandler(controller.executionById)
  );
  router.get('/integration-status', asyncHandler(controller.integrationStatus));

  return router;
}
