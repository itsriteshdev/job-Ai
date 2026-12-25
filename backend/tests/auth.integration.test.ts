import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { resetEnvCache } from '../src/config/env';
import { createInMemoryPrisma } from './helpers/inMemoryPrisma';

function extractCookie(setCookies: string[] | string | undefined, name: string): string | null {
  if (!setCookies) return null;
  const list = Array.isArray(setCookies) ? setCookies : [setCookies];
  for (const cookie of list) {
    if (cookie.startsWith(`${name}=`)) {
      return cookie.split(';')[0].slice(name.length + 1);
    }
  }
  return null;
}

describe('Authentication, Refresh Token Rotation, CSRF & Security', () => {
  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
    process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-that-is-longer-than-32-chars';
    process.env.CORS_ALLOWED_ORIGINS = 'http://localhost:5173';
    process.env.BCRYPT_SALT_ROUNDS = '10';
    resetEnvCache();
  });

  const validRegistration = {
    name: 'Alex Morgan',
    email: 'alex@example.com',
    password: 'StrongPassword1',
    confirmPassword: 'StrongPassword1',
  };

  it('registers a user, creates personal OWNER workspace, sets secure cookies, and hides secrets', async () => {
    const { prisma } = createInMemoryPrisma();
    const app = createApp(prisma);

    const res = await request(app)
      .post('/api/v1/auth/register')
      .send(validRegistration)
      .expect(201);

    expect(res.body.success).toBe(true);
    expect(res.body.data.accessToken).toBeTypeOf('string');
    expect(res.body.data.user.email).toBe('alex@example.com');
    expect(res.body.data.user).not.toHaveProperty('passwordHash');
    expect(res.body.data.user).not.toHaveProperty('password');
    expect(res.body.data.tenant.isPersonal).toBe(true);
    expect(res.body.data.tenant.role).toBe('OWNER');
    expect(res.body.data.tenant.name).toBe("Alex's Workspace");

    // Verify Helmet header & removed X-Powered-By
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');

    // Verify HTTP-only refresh cookie and CSRF cookie
    const setCookies = res.headers['set-cookie'] as unknown as string[];
    const refreshHeader = setCookies.find((c) => c.startsWith('jp_refresh_token='));
    expect(refreshHeader).toBeDefined();
    expect(refreshHeader).toMatch(/HttpOnly/i);
    expect(refreshHeader).toMatch(/SameSite=Lax/i);
    expect(extractCookie(setCookies, 'jp_csrf_token')).toBeTruthy();
  });

  it('rejects duplicate email registration and weak passwords', async () => {
    const { prisma } = createInMemoryPrisma();
    const app = createApp(prisma);

    await request(app).post('/api/v1/auth/register').send(validRegistration).expect(201);

    const dup = await request(app)
      .post('/api/v1/auth/register')
      .send(validRegistration)
      .expect(409);
    expect(dup.body.error.code).toBe('EMAIL_ALREADY_EXISTS');

    const weak = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...validRegistration, email: 'other@example.com', password: 'weak', confirmPassword: 'weak' })
      .expect(422);
    expect(weak.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('logs in, accesses protected /auth/me, and rejects unauthenticated requests', async () => {
    const { prisma } = createInMemoryPrisma();
    const app = createApp(prisma);

    await request(app).post('/api/v1/auth/register').send(validRegistration).expect(201);

    await request(app).get('/api/v1/auth/me').expect(401);

    const badLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: validRegistration.email, password: 'WrongPassword1' })
      .expect(401);
    expect(badLogin.body.error.code).toBe('INVALID_CREDENTIALS');

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: validRegistration.email, password: validRegistration.password, rememberMe: true })
      .expect(200);

    const token = loginRes.body.data.accessToken as string;
    const setCookies = loginRes.headers['set-cookie'] as unknown as string[];
    const refreshHeader = setCookies.find((c) => c.startsWith('jp_refresh_token='));
    expect(refreshHeader).toMatch(/Expires=/i); // rememberMe sets persistent cookie

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(meRes.body.data.user.email).toBe(validRegistration.email);
    expect(meRes.body.data.workspaces).toHaveLength(1);
    expect(meRes.body.data.user).not.toHaveProperty('passwordHash');
  });

  it('enforces CSRF, rotates refresh tokens, and detects refresh token reuse', async () => {
    const { prisma, getRefreshTokens } = createInMemoryPrisma();
    const app = createApp(prisma);

    const regRes = await request(app)
      .post('/api/v1/auth/register')
      .send(validRegistration)
      .expect(201);

    const initialCookies = regRes.headers['set-cookie'] as unknown as string[];
    const initialRefresh = extractCookie(initialCookies, 'jp_refresh_token')!;
    const initialCsrf = extractCookie(initialCookies, 'jp_csrf_token')!;

    // Missing CSRF token is blocked
    const noCsrf = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`jp_refresh_token=${initialRefresh}`])
      .expect(403);
    expect(noCsrf.body.error.code).toBe('CSRF_TOKEN_MISSING');

    // Valid CSRF rotates refresh token
    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', [
        `jp_refresh_token=${initialRefresh}`,
        `jp_csrf_token=${initialCsrf}`,
      ])
      .set('X-CSRF-Token', initialCsrf)
      .expect(200);

    const rotatedCookies = refreshRes.headers['set-cookie'] as unknown as string[];
    const rotatedRefresh = extractCookie(rotatedCookies, 'jp_refresh_token')!;
    const rotatedCsrf = extractCookie(rotatedCookies, 'jp_csrf_token')!;
    expect(rotatedRefresh).not.toBe(initialRefresh);

    // Replaying the OLD revoked token triggers family revocation
    const reuseRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', [
        `jp_refresh_token=${initialRefresh}`,
        `jp_csrf_token=${rotatedCsrf}`,
      ])
      .set('X-CSRF-Token', rotatedCsrf)
      .expect(401);
    expect(reuseRes.body.error.code).toBe('REFRESH_TOKEN_REUSED');

    // Every token in that family is now revoked
    const allTokens = getRefreshTokens();
    expect(allTokens.every((t) => t.revokedAt !== null)).toBe(true);

    // Subsequent attempt with rotated token must also fail
    await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', [
        `jp_refresh_token=${rotatedRefresh}`,
        `jp_csrf_token=${rotatedCsrf}`,
      ])
      .set('X-CSRF-Token', rotatedCsrf)
      .expect(401);
  });

  it('revokes refresh token on logout and clears cookies', async () => {
    const { prisma } = createInMemoryPrisma();
    const app = createApp(prisma);

    const regRes = await request(app)
      .post('/api/v1/auth/register')
      .send(validRegistration)
      .expect(201);

    const cookies = regRes.headers['set-cookie'] as unknown as string[];
    const refresh = extractCookie(cookies, 'jp_refresh_token')!;
    const csrf = extractCookie(cookies, 'jp_csrf_token')!;

    await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', [`jp_refresh_token=${refresh}`, `jp_csrf_token=${csrf}`])
      .set('X-CSRF-Token', csrf)
      .expect(200);

    await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`jp_refresh_token=${refresh}`, `jp_csrf_token=${csrf}`])
      .set('X-CSRF-Token', csrf)
      .expect(401);
  });

  it('blocks disallowed CORS origins and handles forgot-password generically', async () => {
    const { prisma, getPasswordResetTokens } = createInMemoryPrisma();
    const app = createApp(prisma);

    await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://malicious.example.com')
      .expect(403);

    await request(app).post('/api/v1/auth/register').send(validRegistration).expect(201);

    const existingRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: validRegistration.email })
      .expect(200);

    const missingRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'nobody@example.com' })
      .expect(200);

    expect(existingRes.body.data.message).toBe(missingRes.body.data.message);
    expect(getPasswordResetTokens()).toHaveLength(1);
  });
});
