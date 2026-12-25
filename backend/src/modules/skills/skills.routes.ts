import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { validate } from '../../middleware/validate.middleware';
import { uuidParamSchema } from '../../utils/validation';
import { SkillsService } from './skills.service';
import { SkillsController } from './skills.controller';
import {
  createSkillSchema,
  listSkillsQuerySchema,
  updateSkillSchema,
} from './skills.schema';

export function createSkillsRouter(
  prisma: PrismaClient,
  requireAuth: RequestHandler
): Router {
  const router = Router();
  const service = new SkillsService(prisma);
  const controller = new SkillsController(service);

  router.use(requireAuth);

  router.get('/', validate({ query: listSkillsQuerySchema }), asyncHandler(controller.list));
  router.post('/', validate({ body: createSkillSchema }), asyncHandler(controller.create));
  router.put(
    '/:id',
    validate({ params: uuidParamSchema, body: updateSkillSchema }),
    asyncHandler(controller.update)
  );
  router.delete('/:id', validate({ params: uuidParamSchema }), asyncHandler(controller.remove));

  return router;
}
