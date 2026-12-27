import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { resetEnvCache } from '../src/config/env';
import {
  GeminiJobAnalysisClient,
  JobAnalysisValidationError,
} from '../src/modules/job-analysis/jobAnalysis.service';
import type { JobAnalysisAiClient } from '../src/modules/job-analysis/jobAnalysis.types';
import { createInMemoryPrisma } from './helpers/inMemoryPrisma';

describe('Phase 4: AI Job Description Analyzer', () => {
  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
    process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-that-is-longer-than-32-chars';
    process.env.CORS_ALLOWED_ORIGINS = 'http://localhost:5173';
    process.env.BCRYPT_SALT_ROUNDS = '10';
    process.env.GEMINI_API_KEY = 'test-key';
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
    return res.body.data.accessToken as string;
  }

  const makeMockAi = (): JobAnalysisAiClient & { callCount: number } => {
    const client = {
      callCount: 0,
      analyzeJobDescription: vi.fn(async () => {
        client.callCount += 1;
        return {
          data: {
            basicInfo: {
              jobTitle: 'Backend Engineer',
              companyName: 'Orbit Labs',
              jobCategory: 'Software Engineering',
              department: 'Platform',
              employmentType: 'FULL_TIME' as const,
              remoteType: 'REMOTE' as const,
              jobLocation: 'Remote',
            },
            summary: 'Build scalable TypeScript and PostgreSQL APIs for cloud workflows.',
            technicalSkills: [
              {
                skillName: 'TypeScript',
                category: 'PROGRAMMING_LANGUAGE' as const,
                requirementType: 'MANDATORY' as const,
                importance: 'HIGH' as const,
                evidence: 'Required: strong proficiency in TypeScript',
              },
              {
                skillName: 'Redis',
                category: 'DATABASE' as const,
                requirementType: 'PREFERRED' as const,
                importance: 'MEDIUM' as const,
                evidence: 'Nice to have: experience with Redis queues',
              },
            ],
            softSkills: [
              {
                skillName: 'Communication',
                category: 'SOFT_SKILL' as const,
                requirementType: 'MANDATORY' as const,
                importance: 'HIGH' as const,
                evidence: 'Clear written communication across distributed teams',
              },
            ],
            education: {
              minimumEducation: null,
              requiredDegree: null,
              preferredDegree: null,
              specializations: [],
              certifications: [],
              otherEligibility: [],
              evidence: null,
            },
            experience: {
              experienceMin: 3,
              experienceMax: 6,
              fresherEligible: null, // Never assumed!
              internshipEligible: null,
              industryExperience: '3+ years building backend web APIs',
              projectExperience: null,
              evidence: '3-6 years of production backend experience',
            },
            responsibilities: ['Design and ship Express REST APIs', 'Maintain PostgreSQL schemas'],
            qualifications: [
              {
                description: '3+ years backend engineering experience',
                isMandatory: true,
                evidence: '3-6 years of production backend experience',
              },
            ],
            preferredQualifications: [
              {
                description: 'Experience with Redis queues',
                isMandatory: false,
                evidence: 'Nice to have: experience with Redis queues',
              },
            ],
            additionalInfo: {
              salaryMin: null,
              salaryMax: null,
              salaryCurrency: null,
              benefits: ['Flexible remote schedule'],
              applicationDeadline: null,
              travelRequirements: null,
              noticePeriod: null,
              additionalRequirements: [],
            },
          },
          modelName: 'gemini-2.5-flash',
          processingMs: 320,
          promptTokens: 410,
          completionTokens: 280,
          totalTokens: 690,
          retryCount: 0,
        };
      }),
    };
    return client;
  };

  it('analyzes a job, preserves missing null fields, caches unchanged descriptions, supports reanalyze & history, and enforces tenant isolation', async () => {
    const { prisma } = createInMemoryPrisma();
    const mockAi = makeMockAi();
    const app = createApp(prisma, { jobAnalysis: { aiClient: mockAi } });

    const tokenA = await registerUser(app, 'Alice', 'alice@example.com');
    const tokenB = await registerUser(app, 'Bob', 'bob@example.com');

    const jobRes = await request(app)
      .post('/api/v1/jobs/manual')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'Backend Engineer',
        companyName: 'Orbit Labs',
        remoteType: 'REMOTE',
        description:
          'Required: strong proficiency in TypeScript. 3-6 years of production backend experience. Nice to have: experience with Redis queues.',
      })
      .expect(201);
    const jobId = jobRes.body.data.id as string;

    // First analysis calls Gemini once
    const first = await request(app)
      .post(`/api/v1/jobs/${jobId}/analyze`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ sync: true })
      .expect(200);
    expect(first.body.data.cached).toBe(false);
    expect(mockAi.callCount).toBe(1);
    expect(first.body.data.analysis.status).toBe('COMPLETED');
    expect(first.body.data.analysis.minimumEducation).toBeNull();
    expect(first.body.data.analysis.salaryMin).toBeNull();
    expect(first.body.data.analysis.fresherEligible).toBeNull();

    const tsSkill = first.body.data.analysis.skills.find((s: any) => s.skillName === 'TypeScript');
    const redisSkill = first.body.data.analysis.skills.find((s: any) => s.skillName === 'Redis');
    expect(tsSkill.requirementType).toBe('MANDATORY');
    expect(redisSkill.requirementType).toBe('PREFERRED');

    // Second analysis with unchanged description reuses cache (Gemini NOT called again!)
    const second = await request(app)
      .post(`/api/v1/jobs/${jobId}/analyze`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ sync: true })
      .expect(200);
    expect(second.body.data.cached).toBe(true);
    expect(mockAi.callCount).toBe(1);

    // Explicit reanalyze calls Gemini again
    await request(app)
      .post(`/api/v1/jobs/${jobId}/analysis/reanalyze`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ sync: true })
      .expect(200);
    expect(mockAi.callCount).toBe(2);

    // Tenant isolation: Bob cannot read or trigger analysis on Alice's job
    await request(app)
      .get(`/api/v1/jobs/${jobId}/analysis`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(404);
    await request(app)
      .post(`/api/v1/jobs/${jobId}/analyze`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(404);
    await request(app)
      .get(`/api/v1/job-analysis/${first.body.data.analysis.id}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(404);

    // Changed description sets stale: true
    await (prisma as any).job.update({
      where: { id: jobId },
      data: {
        description:
          'Updated description requiring Go, Kubernetes, and 5+ years of distributed systems engineering.',
      },
    });
    const staleCheck = await request(app)
      .get(`/api/v1/jobs/${jobId}/analysis`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(staleCheck.body.data.stale).toBe(true);

    // History recorded
    const historyRes = await request(app)
      .get(`/api/v1/jobs/${jobId}/analysis/history`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(historyRes.body.data.history.length).toBeGreaterThanOrEqual(2);
  });

  it('rejects insufficient description, handles invalid AI JSON safely, and checks missing GEMINI_API_KEY', async () => {
    const { prisma } = createInMemoryPrisma();
    const failingAi: JobAnalysisAiClient = {
      analyzeJobDescription: vi.fn(async () => {
        throw new JobAnalysisValidationError(['basicInfo'], 2);
      }),
    };
    const app = createApp(prisma, { jobAnalysis: { aiClient: failingAi } });
    const token = await registerUser(app, 'Sam', 'sam@example.com');

    // Short description rejected cleanly
    const shortJob = await request(app)
      .post('/api/v1/jobs/manual')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Short', companyName: 'Test Co', description: 'Short JD text.' })
      .expect(201);
    const shortErr = await request(app)
      .post(`/api/v1/jobs/${shortJob.body.data.id}/analyze`)
      .set('Authorization', `Bearer ${token}`)
      .expect(400);
    expect(shortErr.body.error.code).toBe('INSUFFICIENT_JOB_DESCRIPTION');

    // Validation failure marks FAILED and returns 502
    const validJob = await request(app)
      .post('/api/v1/jobs/manual')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Engineer',
        companyName: 'Test Co',
        description:
          'This is a sufficiently long job description containing real engineering requirements and responsibilities.',
      })
      .expect(201);
    const badAi = await request(app)
      .post(`/api/v1/jobs/${validJob.body.data.id}/analyze`)
      .set('Authorization', `Bearer ${token}`)
      .expect(502);
    expect(badAi.body.error.code).toBe('AI_VALIDATION_FAILED');

    // Missing GEMINI_API_KEY throws clear server error
    delete process.env.GEMINI_API_KEY;
    resetEnvCache();
    const realClient = new GeminiJobAnalysisClient();
    await expect(
      realClient.analyzeJobDescription({
        title: 'Test',
        companyName: 'Co',
        location: null,
        description: 'Long enough job description for validation test.',
      })
    ).rejects.toThrow(/GEMINI_API_KEY/);
  });
});
