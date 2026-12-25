import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { createAuthMiddleware } from '../middleware/auth.middleware';
import { createAuthRouter } from '../modules/auth/auth.routes';
import { createProfilesRouter } from '../modules/profiles/profiles.routes';
import { createTenantsRouter } from '../modules/tenants/tenants.routes';
import {
  createNotificationSettingsRouter,
  createNotificationsRouter,
} from '../modules/notifications/notifications.routes';
import { createUserSettingsRouter } from '../modules/users/users.routes';
import { createDashboardRouter } from '../modules/dashboard/dashboard.routes';
import { createEducationRouter } from '../modules/education/education.routes';
import { createSkillsRouter } from '../modules/skills/skills.routes';
import { createExperienceRouter } from '../modules/experience/experience.routes';
import { createProjectsRouter } from '../modules/projects/projects.routes';
import { createCertificationsRouter } from '../modules/certifications/certifications.routes';
import { createResumesRouter } from '../modules/resumes/resumes.routes';
import type { ResumesServiceDeps } from '../modules/resumes/resumes.service';
import { sendSuccess } from '../utils/apiResponse';

export interface AppDependencies {
  resumes?: ResumesServiceDeps;
}

export function createApiV1Router(prisma: PrismaClient, deps?: AppDependencies): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(prisma);

  router.get('/health', (_req, res) => {
    sendSuccess(res, {
      status: 'ok',
      service: 'jobpilot-ai-backend',
      phase: 2,
      timestamp: new Date().toISOString(),
    });
  });

  router.use('/auth', createAuthRouter(prisma, requireAuth));
  router.use('/profile', createProfilesRouter(prisma, requireAuth));
  router.use('/education', createEducationRouter(prisma, requireAuth));
  router.use('/skills', createSkillsRouter(prisma, requireAuth));
  router.use('/experience', createExperienceRouter(prisma, requireAuth));
  router.use('/projects', createProjectsRouter(prisma, requireAuth));
  router.use('/certifications', createCertificationsRouter(prisma, requireAuth));
  router.use('/resumes', createResumesRouter(prisma, requireAuth, deps?.resumes));
  router.use('/settings', createNotificationSettingsRouter(prisma, requireAuth));
  router.use('/settings', createUserSettingsRouter(prisma, requireAuth));
  router.use('/dashboard', createDashboardRouter(prisma, requireAuth));
  router.use('/tenants', createTenantsRouter(prisma, requireAuth));
  router.use('/notifications', createNotificationsRouter(prisma, requireAuth));

  return router;
}
