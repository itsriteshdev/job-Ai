import { Router, type NextFunction, type Request, type Response, type RequestHandler } from 'express';
import multer from 'multer';
import type { PrismaClient } from '@prisma/client';
import { getEnv } from '../../config/env';
import { asyncHandler } from '../../utils/asyncHandler';
import { ApiError } from '../../utils/apiError';
import { validate } from '../../middleware/validate.middleware';
import { createExtractionRateLimiter } from '../../middleware/rateLimit.middleware';
import { uuidParamSchema } from '../../utils/validation';
import { ResumesService, type ResumesServiceDeps } from './resumes.service';
import { ResumesController } from './resumes.controller';
import { confirmExtractionSchema } from './resumes.schema';

function createUploadMiddleware() {
  const maxBytes = getEnv().MAX_RESUME_FILE_SIZE_BYTES;
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxBytes,
      files: 1,
    },
  }).single('file');

  return (req: Request, res: Response, next: NextFunction) => {
    upload(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          next(
            ApiError.badRequest(
              `File exceeds the maximum allowed size of ${getEnv().MAX_RESUME_FILE_SIZE_MB} MB.`,
              undefined,
              'FILE_TOO_LARGE'
            )
          );
          return;
        }
        next(ApiError.badRequest(err.message, undefined, 'UPLOAD_ERROR'));
        return;
      }
      if (err) {
        next(err);
        return;
      }
      next();
    });
  };
}

export function createResumesRouter(
  prisma: PrismaClient,
  requireAuth: RequestHandler,
  deps?: ResumesServiceDeps
): Router {
  const router = Router();
  const service = new ResumesService(prisma, deps);
  const controller = new ResumesController(service);
  const extractionLimiter = createExtractionRateLimiter();
  const handleUpload = createUploadMiddleware();

  router.use(requireAuth);

  router.post('/upload', handleUpload, asyncHandler(controller.upload));
  router.get('/', asyncHandler(controller.list));
  router.get('/:id', validate({ params: uuidParamSchema }), asyncHandler(controller.getById));
  router.get(
    '/:id/download',
    validate({ params: uuidParamSchema }),
    asyncHandler(controller.download)
  );
  router.patch(
    '/:id/primary',
    validate({ params: uuidParamSchema }),
    asyncHandler(controller.setPrimary)
  );
  router.delete('/:id', validate({ params: uuidParamSchema }), asyncHandler(controller.remove));

  router.post(
    '/:id/extract',
    extractionLimiter,
    validate({ params: uuidParamSchema }),
    asyncHandler(controller.extract)
  );
  router.get(
    '/:id/extraction',
    validate({ params: uuidParamSchema }),
    asyncHandler(controller.getExtraction)
  );
  router.post(
    '/:id/confirm-extraction',
    validate({ params: uuidParamSchema, body: confirmExtractionSchema }),
    asyncHandler(controller.confirmExtraction)
  );

  return router;
}
