import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { validate } from '../../middleware/validate.middleware';
import { verifyCsrf } from '../../middleware/csrf.middleware';
import { createAuthRateLimiter } from '../../middleware/rateLimit.middleware';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from './auth.schema';

export function createAuthRouter(prisma: PrismaClient, requireAuth: RequestHandler): Router {
  const router = Router();
  const service = new AuthService(prisma);
  const controller = new AuthController(service);
  const authRateLimiter = createAuthRateLimiter();

  router.get('/csrf', asyncHandler(controller.getCsrfToken));
  router.post(
    '/register',
    authRateLimiter,
    validate({ body: registerSchema }),
    asyncHandler(controller.register)
  );
  router.post(
    '/login',
    authRateLimiter,
    validate({ body: loginSchema }),
    asyncHandler(controller.login)
  );
  router.post('/refresh', verifyCsrf, asyncHandler(controller.refresh));
  router.post('/logout', verifyCsrf, asyncHandler(controller.logout));
  router.get('/me', requireAuth, asyncHandler(controller.me));
  router.post(
    '/forgot-password',
    authRateLimiter,
    validate({ body: forgotPasswordSchema }),
    asyncHandler(controller.forgotPassword)
  );
  router.post(
    '/reset-password',
    authRateLimiter,
    validate({ body: resetPasswordSchema }),
    asyncHandler(controller.resetPassword)
  );

  return router;
}
