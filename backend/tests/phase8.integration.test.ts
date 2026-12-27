import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { resetEnvCache } from '../src/config/env';
import type { JobAnalysisAiClient } from '../src/modules/job-analysis/jobAnalysis.types';
import {
  GreenhouseService,
  buildGreenhouseBoardUrl,
  validateGreenhouseBoardToken,
} from '../src/services/jobSources/greenhouse.service';
import { createInMemoryPrisma } from './helpers/inMemoryPrisma';

describe('Phase 8: Greenhouse Job Board API Integration', () => {
  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
    process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-that-is-longer-than-32-chars';
    process.env.CORS_ALLOWED_ORIGINS = 'http://localhost:5173';
    process.env.BCRYPT_SALT_ROUNDS = '10';
    process.env.LANGSMITH_TRACING = 'false';
    resetEnvCache();
  });

  async function registerUser(app: ReturnType<typeof createApp>, name: string, email: string) {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ name, email, password: 'StrongPassword1', confirmPassword: 'StrongPassword1' })
      .expect(201);
    return {
      accessToken: res.body.data.accessToken as string,
      userId: res.body.data.user.id as string,
      tenantId: res.body.data.tenant.id as string,
    };
  }

  it('strictly validates board tokens and blocks SSRF attempts', () => {
    expect(validateGreenhouseBoardToken('Airbnb')).toBe('airbnb');
    expect(buildGreenhouseBoardUrl('my-company')).toBe(
      'https://boards-api.greenhouse.io/v1/boards/my-company/jobs?content=true'
    );
    expect(() => validateGreenhouseBoardToken('http://evil.com')).toThrow();
    expect(() => validateGreenhouseBoardToken('../admin')).toThrow();
    expect(() => validateGreenhouseBoardToken('foo/bar')).toThrow();
  });

  it('handles live token testing, empty listings, sync deduplication, updates, safe failure retention, global sharing, private saves, admin guard, and AI matching', async () => {
    const { prisma } = createInMemoryPrisma();

    let scenario: 'initial' | 'updated' | 'empty' | 'fail' | 'not_found' = 'initial';
    const mockFetch = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('/bad-board/')) {
        return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 });
      }
      if (scenario === 'not_found') {
        return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 });
      }
      if (scenario === 'fail') {
        return new Response('Internal Server Error', { status: 500 });
      }
      if (scenario === 'empty') {
        return new Response(JSON.stringify({ jobs: [] }), { status: 200 });
      }
      if (scenario === 'updated') {
        // Job 101 updated title/desc; Job 102 removed (should be marked EXPIRED on complete sync!)
        return new Response(
          JSON.stringify({
            jobs: [
              {
                id: 101,
                title: 'Senior Backend Engineer',
                location: { name: 'Remote - US' },
                departments: [{ name: 'Platform Engineering' }],
                offices: [{ name: 'San Francisco' }],
                content: '&lt;p&gt;Build TypeScript and PostgreSQL services.&lt;/p&gt;',
                absolute_url: 'https://boards.greenhouse.io/acme/jobs/101',
                updated_at: '2026-12-27T10:00:00Z',
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          jobs: [
            {
              id: 101,
              title: 'Backend Engineer',
              location: { name: 'San Francisco, CA' },
              departments: [{ name: 'Engineering' }],
              offices: [{ name: 'SF HQ' }],
              content: '&lt;p&gt;Build TypeScript and PostgreSQL APIs.&lt;/p&gt;',
              absolute_url: 'https://boards.greenhouse.io/acme/jobs/101',
              updated_at: '2026-12-26T10:00:00Z',
            },
            {
              id: 102,
              title: 'Frontend Engineer',
              location: { name: 'Remote' },
              departments: [{ name: 'Web' }],
              offices: [{ name: 'Remote' }],
              content: '&lt;p&gt;Build React applications.&lt;/p&gt;',
              absolute_url: 'https://boards.greenhouse.io/acme/jobs/102',
              updated_at: '2026-12-26T11:00:00Z',
            },
          ],
        }),
        { status: 200 }
      );
    });

    const mockAnalysisAi: JobAnalysisAiClient = {
      analyzeJobDescription: vi.fn(async () => ({
        data: {
          basicInfo: {
            jobTitle: 'Backend Engineer',
            companyName: 'Acme Corp',
            jobCategory: 'Engineering',
            department: 'Engineering',
            employmentType: 'FULL_TIME',
            remoteType: 'ONSITE',
            jobLocation: 'San Francisco, CA',
          },
          summary: 'Backend role with TypeScript and PostgreSQL.',
          technicalSkills: [
            { skillName: 'TypeScript', category: 'PROGRAMMING_LANGUAGE', requirementType: 'MANDATORY', importance: 'HIGH', evidence: 'TypeScript' },
            { skillName: 'PostgreSQL', category: 'DATABASE', requirementType: 'MANDATORY', importance: 'HIGH', evidence: 'PostgreSQL' },
          ],
          softSkills: [],
          education: { minimumEducation: null, requiredDegree: null, preferredDegree: null, specializations: [], certifications: [], otherEligibility: [], evidence: null },
          experience: { experienceMin: null, experienceMax: null, fresherEligible: null, internshipEligible: null, industryExperience: null, projectExperience: null, evidence: null },
          responsibilities: ['Build APIs'],
          qualifications: [],
          preferredQualifications: [],
          additionalInfo: { salaryMin: null, salaryMax: null, salaryCurrency: null, benefits: [], applicationDeadline: null, travelRequirements: null, noticePeriod: null, additionalRequirements: [] },
        },
        modelName: 'gemini-2.5-flash',
        processingMs: 80,
        promptTokens: 90,
        completionTokens: 80,
        totalTokens: 170,
        retryCount: 0,
      })),
    };

    const greenhouseService = new GreenhouseService(mockFetch as unknown as typeof fetch);
    const app = createApp(prisma, {
      jobs: { greenhouseService },
      jobAnalysis: { aiClient: mockAnalysisAi },
    });

    const alice = await registerUser(app, 'Alice Admin', 'alice@example.com');
    const bob = await registerUser(app, 'Bob User', 'bob@example.com');
    const eve = await registerUser(app, 'Eve Member', 'eve@example.com');
    await prisma.tenantMember.create({
      data: { userId: eve.userId, tenantId: alice.tenantId, role: 'MEMBER' },
    });

    // Regular MEMBER cannot manage Greenhouse sources
    await request(app)
      .get('/api/v1/job-sources/greenhouse')
      .set('Authorization', `Bearer ${eve.accessToken}`)
      .set('X-Tenant-Id', alice.tenantId)
      .expect(403);

    // Invalid board token rejected cleanly
    const badTest = await request(app)
      .post('/api/v1/job-sources/greenhouse/test')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({ boardToken: 'bad-board' })
      .expect(200);
    expect(badTest.body.data.valid).toBe(false);

    // Add valid company board
    const boardRes = await request(app)
      .post('/api/v1/job-sources/greenhouse')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({ companyName: 'Acme Corp', boardToken: 'acme', validateLive: true })
      .expect(201);
    const boardId = boardRes.body.data.id as string;

    // First manual sync: creates 2 global jobs
    const sync1 = await request(app)
      .post(`/api/v1/job-sources/greenhouse/${boardId}/sync`)
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(200);
    expect(sync1.body.data.jobsCreated).toBe(2);
    expect(sync1.body.data.duplicatesSkipped).toBe(0);

    // Second manual sync with unchanged payload: 0 created, 2 duplicates skipped!
    const sync2 = await request(app)
      .post(`/api/v1/job-sources/greenhouse/${boardId}/sync`)
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(200);
    expect(sync2.body.data.jobsCreated).toBe(0);
    expect(sync2.body.data.duplicatesSkipped).toBe(2);

    // Both Alice and Bob see the globally shared Greenhouse jobs (filtered by company & department!)
    const bobJobs = await request(app)
      .get('/api/v1/jobs?company=Acme&department=Engineering')
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .expect(200);
    expect(bobJobs.body.data.jobs).toHaveLength(1);
    expect(bobJobs.body.data.jobs[0].externalMetadata.provider).toBe('GREENHOUSE');
    expect(bobJobs.body.data.jobs[0].externalMetadata.applicationUrl).toBe(
      'https://boards.greenhouse.io/acme/jobs/101'
    );
    const sharedJobId = bobJobs.body.data.jobs[0].id as string;

    // Bob saves the job & verifies Alice's saved jobs remain strictly private!
    await request(app)
      .post(`/api/v1/saved-jobs/${sharedJobId}`)
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .send({ status: 'SAVED' })
      .expect(201);
    const aliceSaved = await request(app)
      .get('/api/v1/saved-jobs')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(200);
    expect(aliceSaved.body.data.savedJobs).toHaveLength(0);

    // Bob can analyze & match the shared Greenhouse job with his own verified skill!
    await request(app)
      .post('/api/v1/skills')
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .send({ name: 'TypeScript', category: 'PROGRAMMING_LANGUAGE', level: 'ADVANCED', isVerified: true })
      .expect(201);
    await request(app)
      .post(`/api/v1/jobs/${sharedJobId}/analyze`)
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .expect(200);
    const bobMatch = await request(app)
      .post(`/api/v1/jobs/${sharedJobId}/match`)
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .expect(200);
    expect(bobMatch.body.data.overallScore).toBeGreaterThan(0);

    // Alice CANNOT access Bob's match report (strict user/tenant isolation!)
    await request(app)
      .get(`/api/v1/matches/${bobMatch.body.data.id}`)
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(404);

    // FAILED sync MUST NOT deactivate existing active jobs!
    scenario = 'fail';
    const failSync = await request(app)
      .post(`/api/v1/job-sources/greenhouse/${boardId}/sync`)
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(502);
    expect(failSync.body.data.status).toBe('FAILED');
    expect(failSync.body.data.jobsDeactivated).toBe(0);

    const stillActiveAfterFailure = await request(app)
      .get('/api/v1/jobs?company=Acme')
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .expect(200);
    expect(stillActiveAfterFailure.body.data.jobs).toHaveLength(2);

    // COMPLETE successful update sync updates job 101 AND deactivates disappeared job 102!
    scenario = 'updated';
    const updateSync = await request(app)
      .post(`/api/v1/job-sources/greenhouse/${boardId}/sync`)
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(200);
    expect(updateSync.body.data.jobsUpdated).toBe(1);
    expect(updateSync.body.data.jobsDeactivated).toBe(1);

    const afterUpdate = await request(app)
      .get('/api/v1/jobs?company=Acme')
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .expect(200);
    expect(afterUpdate.body.data.jobs).toHaveLength(1);
    expect(afterUpdate.body.data.jobs[0].title).toBe('Senior Backend Engineer');

    // Empty listing completes cleanly
    scenario = 'empty';
    const emptySync = await request(app)
      .post(`/api/v1/job-sources/greenhouse/${boardId}/sync`)
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(200);
    expect(emptySync.body.data.status).toBe('COMPLETED');
    expect(emptySync.body.data.jobsFound).toBe(0);
    expect(emptySync.body.data.jobsDeactivated).toBe(1);
  });
});
