import type { CookieOptions, Response } from 'express';
import { getEnv } from '../config/env';

export const REFRESH_TOKEN_COOKIE_NAME = 'jp_refresh_token';
export const CSRF_COOKIE_NAME = 'jp_csrf_token';

function baseCookieOptions(): CookieOptions {
  const env = getEnv();
  return {
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

export function setRefreshTokenCookie(
  res: Response,
  token: string,
  expiresAt: Date,
  rememberMe: boolean
): void {
  const options: CookieOptions = {
    ...baseCookieOptions(),
    httpOnly: true,
    path: '/api/v1/auth',
    ...(rememberMe ? { expires: expiresAt } : {}),
  };
  res.cookie(REFRESH_TOKEN_COOKIE_NAME, token, options);
}

export function clearRefreshTokenCookie(res: Response): void {
  res.clearCookie(REFRESH_TOKEN_COOKIE_NAME, {
    ...baseCookieOptions(),
    httpOnly: true,
    path: '/api/v1/auth',
  });
}

export function setCsrfCookie(res: Response, csrfToken: string): void {
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    ...baseCookieOptions(),
    httpOnly: false, // Readable by frontend JS for double-submit header
    path: '/',
  });
}

export function clearCsrfCookie(res: Response): void {
  res.clearCookie(CSRF_COOKIE_NAME, {
    ...baseCookieOptions(),
    httpOnly: false,
    path: '/',
  });
}
