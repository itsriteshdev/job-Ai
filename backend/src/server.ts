import { getEnv } from './config/env';
import { logger } from './config/logger';
import { disconnectPrisma, prisma } from './config/prisma';
import { jobIngestionQueue } from './services/queue/jobIngestion.queue';
import { jobAnalysisQueue } from './services/queue/jobAnalysis.queue';
import { JobSourcesService } from './modules/jobSources/jobSources.service';
import { JobAnalysisService } from './modules/job-analysis/jobAnalysis.service';
import { JobSyncService } from './services/jobSources/jobSync.service';
import { createApp } from './app';

function bootstrap(): void {
  const env = getEnv();
  const app = createApp(prisma);

  const jobSourcesService = new JobSourcesService(prisma);
  if (jobIngestionQueue.startWorker((payload) => jobSourcesService.executeIngestion(payload))) {
    logger.info('BullMQ job ingestion worker started.');
  }

  const jobSyncService = new JobSyncService(prisma);
  jobSyncService.startScheduler();

  const jobAnalysisService = new JobAnalysisService(prisma);
  if (
    jobAnalysisQueue.startWorker(async (payload) => {
      await jobAnalysisService.runAnalysisJob(payload);
    })
  ) {
    logger.info('BullMQ job analysis worker started.');
  }

  const server = app.listen(env.PORT, () => {
    logger.info(`JobPilot AI API listening on http://localhost:${env.PORT}/api/v1`, {
      env: env.NODE_ENV,
      port: env.PORT,
    });
  });

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    jobSyncService.stopScheduler();
    server.close(async () => {
      await jobAnalysisQueue.close();
      await jobIngestionQueue.close();
      await disconnectPrisma();
      logger.info('Server stopped cleanly.');
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap();
