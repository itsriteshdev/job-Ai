import express, { type Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import type { PrismaClient } from '@prisma/client';
import { buildCorsOptions } from './config/cors';
import { attachRequestId } from './middleware/requestId.middleware';
import { createApiRateLimiter } from './middleware/rateLimit.middleware';
import { notFoundHandler } from './middleware/notFound.middleware';
import { errorHandler } from './middleware/error.middleware';
import { createApiV1Router, type AppDependencies } from './routes';

export function createApp(prisma: PrismaClient, deps?: AppDependencies): Express {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(attachRequestId);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(cors(buildCorsOptions()));
  app.use(express.json({ limit: '512kb' }));
  app.use(express.urlencoded({ extended: false, limit: '512kb' }));
  app.use(cookieParser());
  app.use('/api', createApiRateLimiter());

  app.use('/api/v1', createApiV1Router(prisma, deps));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
