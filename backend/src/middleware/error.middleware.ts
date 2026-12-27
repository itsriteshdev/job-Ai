import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { ApiError } from '../utils/apiError';
import { logger } from '../config/logger';

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  let apiError: ApiError;

  if (err instanceof ApiError) {
    apiError = err;
  } else if (err instanceof ZodError) {
    apiError = ApiError.validation(
      'Invalid request data',
      err.issues.map((issue) => ({
        field: issue.path.join('.') || undefined,
        message: issue.message,
      }))
    );
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      apiError = ApiError.conflict('A record with that unique value already exists.', 'UNIQUE_CONSTRAINT');
    } else if (err.code === 'P2025') {
      apiError = ApiError.notFound('Requested record was not found.');
    } else if (err.code === 'P2021' || err.code === 'P2022') {
      logger.error('Prisma schema mismatch error', {
        code: err.code,
        meta: err.meta,
        requestId: req.requestId,
      });
      apiError = ApiError.internal(
        process.env.NODE_ENV === 'production'
          ? 'A database error occurred.'
          : `Database schema out of date (${err.code}). Run "npx prisma migrate deploy".`
      );
    } else {
      logger.error('Prisma known error', {
        code: err.code,
        meta: err.meta,
        requestId: req.requestId,
      });
      apiError = ApiError.internal('A database error occurred.');
    }
  } else if (err instanceof Prisma.PrismaClientInitializationError) {
    logger.error('Prisma initialization/connection error', {
      errorCode: err.errorCode,
      requestId: req.requestId,
      message: err.message,
    });
    apiError = ApiError.internal(
      process.env.NODE_ENV === 'production'
        ? 'Database service is temporarily unavailable.'
        : 'Unable to connect to the PostgreSQL database. Check DATABASE_URL and network access.'
    );
  } else if (
    err instanceof SyntaxError &&
    typeof err === 'object' &&
    err !== null &&
    'status' in err &&
    (err as { status?: number }).status === 400
  ) {
    apiError = ApiError.badRequest('Malformed JSON request body.', undefined, 'INVALID_JSON');
  } else {
    logger.error('Unhandled error', {
      requestId: req.requestId,
      path: req.path,
      error: err instanceof Error ? err.message : String(err),
      ...(process.env.NODE_ENV !== 'production' && err instanceof Error
        ? { stack: err.stack }
        : {}),
    });
    apiError = ApiError.internal('An unexpected error occurred.');
  }

  if (apiError.statusCode >= 500) {
    logger.error(apiError.message, { requestId: req.requestId, path: req.path, code: apiError.code });
  }

  res.status(apiError.statusCode).json({
    success: false,
    error: {
      code: apiError.code,
      message: apiError.message,
      ...(apiError.details && apiError.details.length > 0 ? { details: apiError.details } : {}),
      ...(req.requestId ? { requestId: req.requestId } : {}),
    },
  });
}
