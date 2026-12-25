import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { resetEnvCache } from '../src/config/env';
import { createInMemoryPrisma } from './helpers/inMemoryPrisma';

describe('Multi-Tenant Isolation, Dashboard, Profile & Settings', () => {
  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
    process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-that-is-longer-than-32-chars';
    process.env.CORS_ALLOWED_ORIGINS = 'http://localhost:5173';
    process.env.BCRYPT_SALT_ROUNDS = '10';
    resetEnvCache();
  });

  async function registerUser(app: ReturnType<typeof createApp>, name: string, email: string) {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        name,
        email,
        password: 'StrongPassword1',
        confirmPassword: 'StrongPassword1',
      })
      .expect(201);

    return {
      accessToken: res.body.data.accessToken as string,
      user: res.body.data.user as { id: string; name: string; email: string },
      tenant: res.body.data.tenant as { id: string; name: string; slug: string; role: string },
    };
  }

  it('strictly prevents User A from accessing User B tenant via forged X-Tenant-Id header', async () => {
    const { prisma, seedNotification } = createInMemoryPrisma();
    const app = createApp(prisma);

    const userA = await registerUser(app, 'Alice Carter', 'alice@example.com');
    const userB = await registerUser(app, 'Bob Jenkins', 'bob@example.com');

    seedNotification({
      tenantId: userB.tenant.id,
      userId: userB.user.id,
      title: 'Private Workspace Alert',
      message: 'Only Bob should see this.',
    });

    // Forged tenant header must be rejected with 403
    const forgedTenantRes = await request(app)
      .get('/api/v1/tenants/current')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .set('X-Tenant-Id', userB.tenant.id)
      .expect(403);
    expect(forgedTenantRes.body.error.code).toBe('TENANT_ACCESS_DENIED');

    // Forged header on dashboard overview must also be blocked
    await request(app)
      .get('/api/v1/dashboard/overview')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .set('X-Tenant-Id', userB.tenant.id)
      .expect(403);

    // User A only sees their own members and zero notifications
    const membersA = await request(app)
      .get('/api/v1/tenants/members')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .expect(200);
    expect(membersA.body.data.members).toHaveLength(1);
    expect(membersA.body.data.members[0].email).toBe('alice@example.com');

    const notifA = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .expect(200);
    expect(notifA.body.data.notifications).toHaveLength(0);

    // User B sees their own notification
    const notifB = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${userB.accessToken}`)
      .expect(200);
    expect(notifB.body.data.notifications).toHaveLength(1);
    expect(notifB.body.data.notifications[0].title).toBe('Private Workspace Alert');
  });

  it('returns honest zero counts on dashboard overview with real profile completion', async () => {
    const { prisma } = createInMemoryPrisma();
    const app = createApp(prisma);

    const user = await registerUser(app, 'Jordan Lee', 'jordan@example.com');

    const overviewRes = await request(app)
      .get('/api/v1/dashboard/overview')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .expect(200);

    expect(overviewRes.body.data.greeting).toBe('Welcome back, Jordan');
    expect(overviewRes.body.data.stats).toEqual({
      jobsDiscovered: 0,
      matchedJobs: 0,
      resumesGenerated: 0,
      applicationsSubmitted: 0,
    });
    expect(overviewRes.body.data.dataPhase.hasJobData).toBe(false);
    expect(overviewRes.body.data.recentActivity).toEqual([]);
    // Phase 2 weighted completion: name only = 1/5 of 15% personal info = 3%
    expect(overviewRes.body.data.profileCompletion.percentage).toBe(3);
  });

  it('updates profile, notification preferences, privacy settings, and deletes account safely', async () => {
    const { prisma } = createInMemoryPrisma();
    const app = createApp(prisma);

    const user = await registerUser(app, 'Taylor Ray', 'taylor@example.com');

    // Update profile
    const updatedProfile = await request(app)
      .put('/api/v1/profile')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({
        name: 'Taylor Ray',
        headline: 'Staff Software Engineer',
        phone: '+1 555-0100',
        location: 'Austin, TX',
        bio: 'Building resilient distributed web systems.',
      })
      .expect(200);
    // Phase 2 weighted completion: 4/5 personal info (12%) + summary >= 30 chars (10%) = 22%
    expect(updatedProfile.body.data.completion.percentage).toBe(22);

    // Update notification settings
    const notifRes = await request(app)
      .put('/api/v1/settings/notifications')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({
        emailEnabled: false,
        inAppEnabled: true,
        browserEnabled: true,
        weeklyDigest: true,
      })
      .expect(200);
    expect(notifRes.body.data.emailEnabled).toBe(false);
    expect(notifRes.body.data.browserEnabled).toBe(true);
    expect(notifRes.body.data.weeklyDigest).toBe(true);

    // Update privacy settings
    const privacyRes = await request(app)
      .put('/api/v1/settings/privacy')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({
        profileVisibility: 'WORKSPACE',
        allowAnalytics: false,
      })
      .expect(200);
    expect(privacyRes.body.data.profileVisibility).toBe('WORKSPACE');
    expect(privacyRes.body.data.allowAnalytics).toBe(false);

    // Reject wrong confirmation phrase on account deletion
    await request(app)
      .delete('/api/v1/settings/account')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ password: 'StrongPassword1', confirmation: 'NO' })
      .expect(422);

    // Succeed with correct password and DELETE phrase
    await request(app)
      .delete('/api/v1/settings/account')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ password: 'StrongPassword1', confirmation: 'DELETE' })
      .expect(200);

    // Subsequent authenticated request fails
    await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .expect(401);
  });
});
