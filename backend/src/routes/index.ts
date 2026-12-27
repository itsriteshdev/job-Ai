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
import { createJobsRouter } from '../modules/jobs/jobs.routes';
import { createSavedJobsRouter } from '../modules/savedJobs/savedJobs.routes';
import { createJobAlertsRouter } from '../modules/jobAlerts/jobAlerts.routes';
import { createJobSourcesRouter } from '../modules/jobSources/jobSources.routes';
import type { UrlSubmissionResult } from '../services/jobSources/urlSubmitter.service';
import type { JobSourceRegistry } from '../services/jobSources/registry';
import type { GreenhouseService } from '../services/jobSources/greenhouse.service';
import {
  createJobAnalysisJobRoutes,
  createJobAnalysisStandaloneRoutes,
} from '../modules/job-analysis/jobAnalysis.routes';
import type { JobAnalysisServiceDeps } from '../modules/job-analysis/jobAnalysis.service';
import {
  createJobMatchingJobRoutes,
  createMatchesStandaloneRoutes,
} from '../modules/job-matching/jobMatching.routes';
import type { JobMatchingServiceDeps } from '../modules/job-matching/jobMatching.service';
import {
  createGeneratedResumesRoutes,
  createResumeGeneratorActionRoutes,
} from '../modules/resume-generator/resumeGenerator.routes';
import type { ResumeGeneratorServiceDeps } from '../modules/resume-generator/resumeGenerator.service';
import { createObservabilityRouter } from '../modules/observability/observability.routes';
import { createAiEvaluationRouter } from '../modules/ai-evaluation/evaluation.routes';
import { sendSuccess } from '../utils/apiResponse';

export interface AppDependencies {
  resumes?: ResumesServiceDeps;
  jobs?: {
    urlInspector?: (url: string) => Promise<UrlSubmissionResult>;
    registry?: JobSourceRegistry;
    greenhouseService?: GreenhouseService;
  };
  jobAnalysis?: JobAnalysisServiceDeps;
  jobMatching?: JobMatchingServiceDeps;
  resumeGenerator?: ResumeGeneratorServiceDeps;
}

export function createApiV1Router(prisma: PrismaClient, deps?: AppDependencies): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(prisma);

  router.get('/health', (_req, res) => {
    sendSuccess(res, {
      status: 'ok',
      service: 'jobpilot-ai-backend',
      phase: 8,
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
  router.use(
    '/resume-generator',
    createResumeGeneratorActionRoutes(prisma, requireAuth, deps?.resumeGenerator)
  );
  router.use(
    '/generated-resumes',
    createGeneratedResumesRoutes(prisma, requireAuth, deps?.resumeGenerator)
  );
  router.use('/jobs', createJobMatchingJobRoutes(prisma, requireAuth, deps?.jobMatching));
  router.use('/jobs', createJobAnalysisJobRoutes(prisma, requireAuth, deps?.jobAnalysis));
  router.use('/jobs', createJobsRouter(prisma, requireAuth, deps?.jobs));
  router.use(
    '/job-analysis',
    createJobAnalysisStandaloneRoutes(prisma, requireAuth, deps?.jobAnalysis)
  );
  router.use('/matches', createMatchesStandaloneRoutes(prisma, requireAuth, deps?.jobMatching));
  router.use('/saved-jobs', createSavedJobsRouter(prisma, requireAuth));
  router.use('/job-alerts', createJobAlertsRouter(prisma, requireAuth));
  router.use(
    '/job-sources',
    createJobSourcesRouter(prisma, requireAuth, deps?.jobs?.registry, deps?.jobs?.greenhouseService)
  );
  router.use('/settings', createNotificationSettingsRouter(prisma, requireAuth));
  router.use('/settings', createUserSettingsRouter(prisma, requireAuth));
  router.use('/dashboard', createDashboardRouter(prisma, requireAuth));
  router.use('/tenants', createTenantsRouter(prisma, requireAuth));
  router.use('/notifications', createNotificationsRouter(prisma, requireAuth));
  router.use('/observability', createObservabilityRouter(prisma, requireAuth));
  router.use('/ai-evaluation', createAiEvaluationRouter(prisma, requireAuth));

  return router;
}
