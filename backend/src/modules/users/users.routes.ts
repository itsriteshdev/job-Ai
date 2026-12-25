import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { validate } from '../../middleware/validate.middleware';
import { AuthService } from '../auth/auth.service';
import { changePasswordSchema } from '../auth/auth.schema';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { deleteAccountSchema, updatePrivacySettingsSchema } from './users.schema';

export function createUserSettingsRouter(
  prisma: PrismaClient,
  requireAuth: RequestHandler
): Router {
  const router = Router();
  const usersService = new UsersService(prisma);
  const authService = new AuthService(prisma);
  const controller = new UsersController(usersService, authService);

  router.use(requireAuth);

  router.get('/privacy', asyncHandler(controller.getPrivacySettings));
  router.put(
    '/privacy',
    validate({ body: updatePrivacySettingsSchema }),
    asyncHandler(controller.updatePrivacySettings)
  );
  router.put(
    '/password',
    validate({ body: changePasswordSchema }),
    asyncHandler(controller.changePassword)
  );
  router.delete(
    '/account',
    validate({ body: deleteAccountSchema }),
    asyncHandler(controller.deleteAccount)
  );

  return router;
}
