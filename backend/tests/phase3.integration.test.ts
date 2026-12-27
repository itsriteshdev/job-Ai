import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { resetEnvCache } from '../src/config/env';
import { JobSourceRegistry } from '../src/services/jobSources/registry';
import { PassiveCatalogAdapter } from '../src/services/jobSources/adapters';
import type { JobSourceAdapter } from '../src/services/jobSources/types';
import { canonicalizeJobUrl } from '../src/modules/jobs/jobDeduplication';
import { createInMemoryPrisma } from './helpers/inMemoryPrisma';

describe('Phase 3: AI Job Discovery Engine, Deduplication, Alerts, Sources & Isolation', () => {
  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
    process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-that-is-longer-than-32-chars';
    process.env.CORS_ALLOWED_ORIGINS = 'http://localhost:5173';
    process.env.BCRYPT_SALT_ROUNDS = '10';
    delete process.env.REDIS_URL;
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
      user: res.body.data.user as { id: string },
      tenant: res.body.data.tenant as { id: string },
    };
  }

  it('canonicalizes URLs, creates manual jobs, rejects true duplicates, allows distinct locations, and updates dashboard count', async () => {
    const { prisma } = createInMemoryPrisma();
    const app = createApp(prisma);
    const userA = await registerUser(app, 'Alex Morgan', 'alex@example.com');
    const userB = await registerUser(app, 'Jordan Lee', 'jordan@example.com');

    expect(canonicalizeJobUrl('https://Example.com/jobs/123/?utm_source=linkedin&ref=abc#top')).toBe(
      'https://example.com/jobs/123'
    );

    const job1 = await request(app)
      .post('/api/v1/jobs/manual')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .send({
        title: 'Senior Full-Stack Engineer',
        companyName: 'Acme Corp',
        location: 'San Francisco, CA',
        remoteType: 'HYBRID',
        employmentType: 'FULL_TIME',
        experienceMin: 5,
        experienceMax: 8,
        salaryMin: 160000,
        salaryMax: 195000,
        salaryCurrency: 'USD',
        requiredSkills: ['TypeScript', 'React', 'PostgreSQL'],
        jobUrl: 'https://acme.example.com/careers/42?utm_source=newsletter',
        description: 'Build reliable SaaS web platforms across React and Express.',
      })
      .expect(201);

    // Same canonical URL with different tracking params -> 409 DUPLICATE_JOB
    const dupRes = await request(app)
      .post('/api/v1/jobs/manual')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .send({
        title: 'Senior Full-Stack Engineer',
        companyName: 'Acme Corp',
        location: 'San Francisco, CA',
        jobUrl: 'https://acme.example.com/careers/42/?utm_campaign=spring',
        description: 'Build reliable SaaS web platforms across React and Express.',
      })
      .expect(409);
    expect(dupRes.body.error.code).toBe('DUPLICATE_JOB');

    // Same title & company in DIFFERENT location MUST NOT be falsely merged!
    await request(app)
      .post('/api/v1/jobs/manual')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .send({
        title: 'Senior Full-Stack Engineer',
        companyName: 'Acme Corp',
        location: 'London, UK',
        remoteType: 'REMOTE',
        employmentType: 'FULL_TIME',
        experienceMin: 5,
        description: 'European engineering hub role working on core API services.',
      })
      .expect(201);

    // Filter & search
    const filtered = await request(app)
      .get('/api/v1/jobs?remoteType=REMOTE&search=European')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .expect(200);
    expect(filtered.body.data.jobs).toHaveLength(1);
    expect(filtered.body.data.jobs[0].location).toBe('London, UK');

    // Dashboard reflects real live job count (2 for A, 0 for B)
    const dashA = await request(app)
      .get('/api/v1/dashboard/overview')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .expect(200);
    expect(dashA.body.data.stats.jobsDiscovered).toBe(2);

    const dashB = await request(app)
      .get('/api/v1/dashboard/overview')
      .set('Authorization', `Bearer ${userB.accessToken}`)
      .expect(200);
    expect(dashB.body.data.stats.jobsDiscovered).toBe(0);

    // Tenant isolation: User B cannot view User A's job
    await request(app)
      .get(`/api/v1/jobs/${job1.body.data.id}`)
      .set('Authorization', `Bearer ${userB.accessToken}`)
      .expect(404);
  });

  it('handles permitted URL submission, graceful restricted fallback, saved jobs, and job alerts notifications', async () => {
    const { prisma } = createInMemoryPrisma();
    const urlInspector = vi.fn(async (url: string) => {
      if (url.includes('linkedin.com')) {
        return {
          parsed: false,
          requiresManualEntry: true,
          canonicalUrl: url,
          reason: 'LinkedIn restricts automated access. Enter manually.',
        };
      }
      return {
        parsed: true,
        requiresManualEntry: false,
        canonicalUrl: 'https://careers.example.org/roles/99',
        extracted: {
          title: 'Backend Platform Engineer',
          companyName: 'CloudScale',
          description: 'Design resilient Node.js and PostgreSQL services.',
          location: 'Remote',
          remoteType: 'REMOTE' as const,
          employmentType: 'FULL_TIME' as const,
          salaryMin: 140000,
          salaryMax: 170000,
          salaryCurrency: 'USD',
          jobUrl: 'https://careers.example.org/roles/99',
          sourceName: 'user_url',
        },
      };
    });

    const app = createApp(prisma, { jobs: { urlInspector } });
    const user = await registerUser(app, 'Alex Morgan', 'alex@example.com');

    // Create active alert before submitting job
    const alertRes = await request(app)
      .post('/api/v1/job-alerts')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({
        alertName: 'Remote Node Roles',
        keywords: ['PostgreSQL'],
        locations: ['Remote'],
        remotePreference: 'REMOTE',
        frequency: 'INSTANT',
      })
      .expect(201);

    // Toggle alert off then back on
    const toggledOff = await request(app)
      .patch(`/api/v1/job-alerts/${alertRes.body.data.id}/toggle`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .expect(200);
    expect(toggledOff.body.data.isActive).toBe(false);

    await request(app)
      .patch(`/api/v1/job-alerts/${alertRes.body.data.id}/toggle`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .expect(200);

    // Restricted URL falls back gracefully
    const restricted = await request(app)
      .post('/api/v1/jobs/submit-url')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ url: 'https://www.linkedin.com/jobs/view/123456', autoSave: true })
      .expect(200);
    expect(restricted.body.data.requiresManualEntry).toBe(true);
    expect(restricted.body.data.saved).toBe(false);

    // Permitted URL parses and auto-saves
    const submitted = await request(app)
      .post('/api/v1/jobs/submit-url')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ url: 'https://careers.example.org/roles/99', autoSave: true })
      .expect(201);
    expect(submitted.body.data.saved).toBe(true);
    const jobId = submitted.body.data.job.id as string;

    // Alert notification was created automatically!
    const notifs = await request(app)
      .get('/api/v1/job-alerts/notifications')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .expect(200);
    expect(notifs.body.data.notifications).toHaveLength(1);
    expect(notifs.body.data.notifications[0].jobId).toBe(jobId);

    // Save, update notes/status, and delete saved job
    await request(app)
      .post(`/api/v1/saved-jobs/${jobId}`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ status: 'SHORTLISTED', notes: 'Strong stack match' })
      .expect(201);

    const updatedSaved = await request(app)
      .patch(`/api/v1/saved-jobs/${jobId}`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ status: 'PREPARING', notes: 'Drafting tailored resume next' })
      .expect(200);
    expect(updatedSaved.body.data.status).toBe('PREPARING');

    await request(app)
      .delete(`/api/v1/saved-jobs/${jobId}`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .expect(200);
  });

  it('lists honest source statuses, blocks unsupported syncs, and runs authorized ingestion with deduplication logs', async () => {
    const { prisma } = createInMemoryPrisma();
    const mockPartnerAdapter: JobSourceAdapter = {
      sourceName: 'authorized_partner_test',
      displayName: 'Authorized Partner API',
      sourceType: 'AUTHORIZED_API',
      description: 'Test partner API',
      complianceNote: 'Official API',
      validateConnection: async () => ({ connected: true, message: 'Connected' }),
      fetchJobs: async () => [
        {
          sourceJobId: 'ext-1',
          title: 'Platform Engineer',
          companyName: 'Orbit Labs',
          description: 'Manage Kubernetes and observability pipelines.',
          location: 'Remote',
          remoteType: 'REMOTE',
          jobUrl: 'https://orbit.example.com/jobs/ext-1',
        },
        {
          sourceJobId: 'ext-1', // Duplicate in same feed
          title: 'Platform Engineer',
          companyName: 'Orbit Labs',
          description: 'Manage Kubernetes and observability pipelines.',
          location: 'Remote',
          remoteType: 'REMOTE',
          jobUrl: 'https://orbit.example.com/jobs/ext-1',
        },
      ],
      normalizeJob: (raw) =>
        new PassiveCatalogAdapter(
          'authorized_partner_test',
          'Authorized Partner API',
          'AUTHORIZED_API',
          'ACTIVE',
          '',
          '',
          ''
        ).normalizeJob(raw),
      getSourceStatus: async () => ({
        name: 'authorized_partner_test',
        displayName: 'Authorized Partner API',
        sourceType: 'AUTHORIZED_API',
        status: 'ACTIVE',
        connected: true,
        message: 'Connected',
        complianceNote: 'Official API',
      }),
    };

    const registry = new JobSourceRegistry([
      mockPartnerAdapter,
      new PassiveCatalogAdapter(
        'linkedin',
        'LinkedIn',
        'UNSUPPORTED',
        'UNSUPPORTED',
        'Disabled',
        'No scraping.',
        'User-submitted only.'
      ),
    ]);

    const app = createApp(prisma, { jobs: { registry } });
    const admin = await registerUser(app, 'Owner User', 'owner@example.com');

    const sourcesRes = await request(app)
      .get('/api/v1/job-sources')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .expect(200);

    const partnerSource = sourcesRes.body.data.sources.find(
      (s: any) => s.name === 'authorized_partner_test'
    );
    const linkedinSource = sourcesRes.body.data.sources.find((s: any) => s.name === 'linkedin');
    expect(linkedinSource.status).toBe('UNSUPPORTED');

    // Syncing unsupported source is rejected cleanly
    await request(app)
      .post(`/api/v1/job-sources/${linkedinSource.id}/sync`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .expect(400);

    // Authorized partner sync creates 1 job and skips 1 duplicate (inline fallback since REDIS_URL unset)
    const syncRes = await request(app)
      .post(`/api/v1/job-sources/${partnerSource.id}/sync`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .expect(200);
    expect(syncRes.body.data.mode).toBe('inline_fallback');
    expect(syncRes.body.data.log.jobsFound).toBe(2);
    expect(syncRes.body.data.log.jobsCreated).toBe(1);
    expect(syncRes.body.data.log.duplicatesSkipped).toBe(1);

    const logsRes = await request(app)
      .get('/api/v1/job-sources/ingestion-logs')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .expect(200);
    expect(logsRes.body.data.logs).toHaveLength(1);
  });
});
