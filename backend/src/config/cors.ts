import type { CorsOptions } from 'cors';
import { getEnv } from './env';
import { ApiError } from '../utils/apiError';

export function buildCorsOptions(): CorsOptions {
  const env = getEnv();
  const allowedOrigins = new Set(env.CORS_ALLOWED_ORIGINS);

  return {
    origin(origin, callback) {
      // Allow non-browser clients (e.g., curl, server-to-server, supertest) without Origin header
      if (!origin) {
        callback(null, true);
        return;
      }

      if (allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }

      callback(ApiError.forbidden(`Origin ${origin} is not allowed by CORS policy.`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Tenant-Id'],
    exposedHeaders: ['X-Request-Id'],
    maxAge: 600,
  };
}
