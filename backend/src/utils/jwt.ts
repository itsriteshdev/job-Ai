import jwt, { type SignOptions } from 'jsonwebtoken';
import type { TenantRole } from '@prisma/client';
import { getEnv } from '../config/env';
import { ApiError } from './apiError';

export interface AccessTokenPayload {
  sub: string;
  tid: string;
  role: TenantRole;
  type: 'access';
}

export function signAccessToken(payload: Omit<AccessTokenPayload, 'type'>): string {
  const env = getEnv();
  const options: SignOptions = {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
    issuer: 'jobpilot-ai',
    audience: 'jobpilot-ai-web',
  };
  return jwt.sign({ ...payload, type: 'access' }, env.JWT_ACCESS_SECRET, options);
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const env = getEnv();
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      issuer: 'jobpilot-ai',
      audience: 'jobpilot-ai-web',
    });

    if (
      typeof decoded !== 'object' ||
      decoded === null ||
      decoded.type !== 'access' ||
      typeof decoded.sub !== 'string' ||
      typeof decoded.tid !== 'string' ||
      typeof decoded.role !== 'string'
    ) {
      throw ApiError.unauthorized('Invalid access token payload', 'INVALID_TOKEN');
    }

    return decoded as AccessTokenPayload;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof jwt.TokenExpiredError) {
      throw ApiError.unauthorized('Access token has expired', 'TOKEN_EXPIRED');
    }
    throw ApiError.unauthorized('Invalid access token', 'INVALID_TOKEN');
  }
}
