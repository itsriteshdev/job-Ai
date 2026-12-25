import type { NextFunction, Request, Response } from 'express';
import { CSRF_COOKIE_NAME } from '../utils/cookies';
import { ApiError } from '../utils/apiError';
import { timingSafeEqualStrings } from '../utils/crypto';
import { getEnv } from '../config/env';

/**
 * Double-Submit Cookie CSRF protection + Origin check for cookie-authenticated endpoints.
 * Ensures cross-site forms/requests cannot abuse HTTP-only refresh cookies.
 */
export function verifyCsrf(req: Request, _res: Response, next: NextFunction): void {
  const env = getEnv();
  const origin = req.headers.origin;

  if (origin && !env.CORS_ALLOWED_ORIGINS.includes(origin)) {
    next(ApiError.forbidden('Invalid request origin', 'CSRF_ORIGIN_MISMATCH'));
    return;
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.headers['x-csrf-token'];

  if (
    typeof cookieToken !== 'string' ||
    cookieToken.length === 0 ||
    typeof headerToken !== 'string' ||
    headerToken.length === 0
  ) {
    next(ApiError.forbidden('Missing CSRF protection token', 'CSRF_TOKEN_MISSING'));
    return;
  }

  if (!timingSafeEqualStrings(cookieToken, headerToken)) {
    next(ApiError.forbidden('Invalid CSRF protection token', 'CSRF_TOKEN_INVALID'));
    return;
  }

  next();
}
