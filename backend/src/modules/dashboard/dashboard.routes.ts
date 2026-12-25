import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { DashboardService } from './dashboard.service';
import { DashboardController } from './dashboard.controller';

export function createDashboardRouter(
  prisma: PrismaClient,
  requireAuth: RequestHandler
): Router {
  const router = Router();
  const service = new DashboardService(prisma);
  const controller = new DashboardController(service);

  router.use(requireAuth);

  router.get('/overview', asyncHandler(controller.getOverview));

  return router;
}
