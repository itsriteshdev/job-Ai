import { getEnv } from './config/env';
import { logger } from './config/logger';
import { disconnectPrisma, prisma } from './config/prisma';
import { createApp } from './app';

function bootstrap(): void {
  const env = getEnv();
  const app = createApp(prisma);

  const server = app.listen(env.PORT, () => {
    logger.info(`JobPilot AI API listening on http://localhost:${env.PORT}/api/v1`, {
      env: env.NODE_ENV,
      port: env.PORT,
    });
  });

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await disconnectPrisma();
      logger.info('Server stopped cleanly.');
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap();
