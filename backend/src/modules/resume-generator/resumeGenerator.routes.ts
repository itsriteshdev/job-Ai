import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { validate } from '../../middleware/validate.middleware';
import { createResumeGenRateLimiter } from '../../middleware/rateLimit.middleware';
import {
  generatedResumeIdParamSchema,
  generateResumeBodySchema,
  listGeneratedResumesQuerySchema,
  resumeExportDownloadParamSchema,
  updateGeneratedResumeBodySchema,
} from './resumeGenerator.schema';
import {
  ResumeGeneratorService,
  type ResumeGeneratorServiceDeps,
} from './resumeGenerator.service';
import { ResumeGeneratorController } from './resumeGenerator.controller';

export function createResumeGeneratorActionRoutes(
  prisma: PrismaClient,
  requireAuth: RequestHandler,
  deps?: ResumeGeneratorServiceDeps
): Router {
  const router = Router();
  const service = new ResumeGeneratorService(prisma, deps);
  const controller = new ResumeGeneratorController(service);

  router.use(requireAuth);

  router.get('/templates', asyncHandler(controller.listTemplates));
  router.post(
    '/generate',
    createResumeGenRateLimiter(),
    validate({ body: generateResumeBodySchema }),
    asyncHandler(controller.generate)
  );

  return router;
}

export function createGeneratedResumesRoutes(
  prisma: PrismaClient,
  requireAuth: RequestHandler,
  deps?: ResumeGeneratorServiceDeps
): Router {
  const router = Router();
  const service = new ResumeGeneratorService(prisma, deps);
  const controller = new ResumeGeneratorController(service);

  router.use(requireAuth);

  router.get(
    '/',
    validate({ query: listGeneratedResumesQuerySchema }),
    asyncHandler(controller.list)
  );
  router.get(
    '/:id',
    validate({ params: generatedResumeIdParamSchema }),
    asyncHandler(controller.getById)
  );
  router.put(
    '/:id',
    validate({ params: generatedResumeIdParamSchema, body: updateGeneratedResumeBodySchema }),
    asyncHandler(controller.update)
  );
  router.delete(
    '/:id',
    validate({ params: generatedResumeIdParamSchema }),
    asyncHandler(controller.remove)
  );
  router.get(
    '/:id/history',
    validate({ params: generatedResumeIdParamSchema }),
    asyncHandler(controller.getHistory)
  );
  router.get(
    '/:id/preview-html',
    validate({ params: generatedResumeIdParamSchema }),
    asyncHandler(controller.previewHtml)
  );
  router.post(
    '/:id/export-pdf',
    createResumeGenRateLimiter(),
    validate({ params: generatedResumeIdParamSchema }),
    asyncHandler(controller.exportPdf)
  );
  router.get(
    '/:id/exports',
    validate({ params: generatedResumeIdParamSchema }),
    asyncHandler(controller.listExports)
  );
  router.get(
    '/:id/exports/:exportId/download',
    validate({ params: resumeExportDownloadParamSchema }),
    asyncHandler(controller.downloadExport)
  );

  return router;
}
