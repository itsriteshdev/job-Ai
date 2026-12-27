import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { PrismaClient } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { validate } from '../../middleware/validate.middleware';
import { requireTenantRole } from '../../middleware/tenant.middleware';
import { createJobSyncRateLimiter } from '../../middleware/rateLimit.middleware';
import { uuidParamSchema } from '../../utils/validation';
import { ApiError } from '../../utils/apiError';
import { sendSuccess } from '../../utils/apiResponse';
import type { JobSourceRegistry } from '../../services/jobSources/registry';
import {
  GreenhouseService,
  validateGreenhouseBoardToken,
} from '../../services/jobSources/greenhouse.service';
import { JobSyncService } from '../../services/jobSources/jobSync.service';
import { JobSourcesService } from './jobSources.service';
import { JobSourcesController } from './jobSources.controller';

const addGreenhouseBoardSchema = z.object({
  companyName: z.string().trim().min(1, 'Company name is required').max(160),
  boardToken: z.string().trim().min(1, 'Greenhouse board token is required').max(120),
  validateLive: z.boolean().optional().default(true),
});

const testGreenhouseBoardSchema = z.object({
  boardToken: z.string().trim().min(1, 'Greenhouse board token is required').max(120),
});

export function createJobSourcesRouter(
  prisma: PrismaClient,
  requireAuth: RequestHandler,
  registry?: JobSourceRegistry,
  greenhouseService?: GreenhouseService
): Router {
  const router = Router();
  const service = new JobSourcesService(prisma, registry);
  const controller = new JobSourcesController(service);
  const ghService = greenhouseService ?? new GreenhouseService();
  const syncService = new JobSyncService(prisma, ghService);

  router.use(requireAuth);

  router.get('/', asyncHandler(controller.list));
  router.get(
    '/ingestion-logs',
    requireTenantRole('OWNER', 'ADMIN'),
    asyncHandler(controller.listLogs)
  );

  // Admin-only Greenhouse Board Token Management (Phase 8)
  router.get(
    '/greenhouse',
    requireTenantRole('OWNER', 'ADMIN'),
    asyncHandler(async (_req, res) => {
      const boards = await prisma.greenhouseBoard.findMany({
        orderBy: { companyName: 'asc' },
      });
      sendSuccess(res, { boards });
    })
  );

  router.post(
    '/greenhouse/test',
    requireTenantRole('OWNER', 'ADMIN'),
    validate({ body: testGreenhouseBoardSchema }),
    asyncHandler(async (req, res) => {
      const result = await ghService.testBoardToken(req.body.boardToken);
      sendSuccess(res, result);
    })
  );

  router.post(
    '/greenhouse',
    requireTenantRole('OWNER', 'ADMIN'),
    validate({ body: addGreenhouseBoardSchema }),
    asyncHandler(async (req, res) => {
      const token = validateGreenhouseBoardToken(req.body.boardToken);
      const existing = await prisma.greenhouseBoard.findUnique({
        where: { boardToken: token },
      });
      if (existing) {
        throw ApiError.conflict(
          `Greenhouse board "${token}" is already configured.`,
          'DUPLICATE_BOARD_TOKEN'
        );
      }

      if (req.body.validateLive) {
        const check = await ghService.testBoardToken(token);
        if (!check.valid) {
          throw ApiError.badRequest(
            check.error ?? `Unable to validate Greenhouse board token "${token}".`,
            undefined,
            'INVALID_GREENHOUSE_BOARD'
          );
        }
      }

      const board = await prisma.greenhouseBoard.create({
        data: {
          companyName: req.body.companyName.trim(),
          boardToken: token,
          isActive: true,
        },
      });
      sendSuccess(res, board, 201);
    })
  );

  router.patch(
    '/greenhouse/:id/toggle',
    requireTenantRole('OWNER', 'ADMIN'),
    validate({ params: uuidParamSchema }),
    asyncHandler(async (req, res) => {
      const id = String(req.params.id);
      const board = await prisma.greenhouseBoard.findUnique({ where: { id } });
      if (!board) throw ApiError.notFound('Greenhouse board not found.');
      const updated = await prisma.greenhouseBoard.update({
        where: { id },
        data: { isActive: !board.isActive },
      });
      sendSuccess(res, updated);
    })
  );

  router.delete(
    '/greenhouse/:id',
    requireTenantRole('OWNER', 'ADMIN'),
    validate({ params: uuidParamSchema }),
    asyncHandler(async (req, res) => {
      const id = String(req.params.id);
      const board = await prisma.greenhouseBoard.findUnique({ where: { id } });
      if (!board) throw ApiError.notFound('Greenhouse board not found.');
      await prisma.greenhouseBoard.delete({ where: { id } });
      sendSuccess(res, { deleted: true });
    })
  );

  router.post(
    '/greenhouse/sync-all',
    requireTenantRole('OWNER', 'ADMIN'),
    createJobSyncRateLimiter(),
    asyncHandler(async (req, res) => {
      if (!req.user || !req.tenant) throw ApiError.unauthorized();
      const result = await syncService.syncAllActiveBoards({
        tenantId: req.tenant.id,
        userId: req.user.id,
      });
      sendSuccess(res, result);
    })
  );

  router.post(
    '/greenhouse/:id/sync',
    requireTenantRole('OWNER', 'ADMIN'),
    createJobSyncRateLimiter(),
    validate({ params: uuidParamSchema }),
    asyncHandler(async (req, res) => {
      if (!req.user || !req.tenant) throw ApiError.unauthorized();
      const summary = await syncService.syncGreenhouseBoard(String(req.params.id), {
        tenantId: req.tenant.id,
        userId: req.user.id,
      });
      sendSuccess(res, summary, summary.status === 'COMPLETED' ? 200 : 502);
    })
  );

  router.get(
    '/:id/status',
    validate({ params: uuidParamSchema }),
    asyncHandler(controller.getStatus)
  );
  router.post(
    '/:id/sync',
    requireTenantRole('OWNER', 'ADMIN'),
    createJobSyncRateLimiter(),
    validate({ params: uuidParamSchema }),
    asyncHandler(controller.triggerSync)
  );

  return router;
}
