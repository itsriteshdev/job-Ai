import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { validate } from '../../middleware/validate.middleware';
import { uuidParamSchema } from '../../utils/validation';
import { ProjectsService } from './projects.service';
import { ProjectsController } from './projects.controller';
import {
  createProjectSchema,
  reorderProjectsSchema,
  updateProjectSchema,
} from './projects.schema';

export function createProjectsRouter(
  prisma: PrismaClient,
  requireAuth: RequestHandler
): Router {
  const router = Router();
  const service = new ProjectsService(prisma);
  const controller = new ProjectsController(service);

  router.use(requireAuth);

  router.get('/', asyncHandler(controller.list));
  router.post('/', validate({ body: createProjectSchema }), asyncHandler(controller.create));
  router.patch(
    '/reorder',
    validate({ body: reorderProjectsSchema }),
    asyncHandler(controller.reorder)
  );
  router.put(
    '/:id',
    validate({ params: uuidParamSchema, body: updateProjectSchema }),
    asyncHandler(controller.update)
  );
  router.delete('/:id', validate({ params: uuidParamSchema }), asyncHandler(controller.remove));

  return router;
}
