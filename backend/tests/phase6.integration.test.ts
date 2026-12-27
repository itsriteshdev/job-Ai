import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { resetEnvCache } from '../src/config/env';
import type { JobAnalysisAiClient } from '../src/modules/job-analysis/jobAnalysis.types';
import type {
  ResumeGeneratorAiClient,
  ResumePdfRenderer,
} from '../src/modules/resume-generator/resumeGenerator.types';
import { renderResumeHtml } from '../src/modules/resume-generator/resumePdf.service';
import type { PrivateStorageService } from '../src/services/storage/privateStorage.service';
import { createInMemoryPrisma } from './helpers/inMemoryPrisma';

describe('Phase 6: AI Resume Generator, Factuality Guard, ATS Optimizer & PDF Export', () => {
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
      .send({ name, email, password: 'StrongPassword1', confirmPassword: 'StrongPassword1' })
      .expect(201);
    return res.body.data.accessToken as string;
  }

  function createMemoryStorage(): PrivateStorageService {
    const blobs = new Map<string, Buffer>();
    return {
      provider: 'LOCAL_PRIVATE',
      putObject: vi.fn(async ({ tenantId, extension, buffer }) => {
        const storageKey = `${tenantId}/test-${Date.now()}-${Math.random().toString(16).slice(2)}.${extension}`;
        blobs.set(storageKey, buffer);
        return {
          provider: 'LOCAL_PRIVATE',
          storageKey,
          checksumSha256: 'abc123',
        };
      }),
      getObject: vi.fn(async (key) => {
        const found = blobs.get(key);
        if (!found) throw new Error('missing');
        return found;
      }),
      deleteObject: vi.fn(async (key) => {
        blobs.delete(key);
      }),
    };
  }

  it('guards against hallucinated skills/metrics, computes ATS metrics, supports editing/versioning, exports PDF privately, and enforces tenant isolation', async () => {
    const { prisma } = createInMemoryPrisma();
    const memoryStorage = createMemoryStorage();
    const mockPdfRenderer: ResumePdfRenderer = {
      renderPdf: vi.fn(async (html) => Buffer.from(`%PDF-1.4\n%length:${html.length}\n%%EOF`)),
    };

    const mockAnalysisAi: JobAnalysisAiClient = {
      analyzeJobDescription: vi.fn(async () => ({
        data: {
          basicInfo: {
            jobTitle: 'Backend Engineer',
            companyName: 'CloudScale',
            jobCategory: 'Engineering',
            department: 'Platform',
            employmentType: 'FULL_TIME',
            remoteType: 'REMOTE',
            jobLocation: 'Remote',
          },
          summary: 'Build reliable TypeScript and PostgreSQL backend APIs.',
          technicalSkills: [
            { skillName: 'TypeScript', category: 'PROGRAMMING_LANGUAGE', requirementType: 'MANDATORY', importance: 'HIGH', evidence: 'TS required' },
            { skillName: 'PostgreSQL', category: 'DATABASE', requirementType: 'MANDATORY', importance: 'HIGH', evidence: 'Postgres required' },
            { skillName: 'Rust', category: 'PROGRAMMING_LANGUAGE', requirementType: 'PREFERRED', importance: 'LOW', evidence: 'Rust bonus' },
          ],
          softSkills: [],
          education: {
            minimumEducation: "Bachelor's degree",
            requiredDegree: "Bachelor's degree",
            preferredDegree: null,
            specializations: ['Computer Science'],
            certifications: [],
            otherEligibility: [],
            evidence: 'BS CS',
          },
          experience: {
            experienceMin: 1,
            experienceMax: 4,
            fresherEligible: false,
            internshipEligible: null,
            industryExperience: '1+ year',
            projectExperience: null,
            evidence: '1+ year',
          },
          responsibilities: ['Design REST APIs'],
          qualifications: [],
          preferredQualifications: [],
          additionalInfo: {
            salaryMin: null,
            salaryMax: null,
            salaryCurrency: null,
            benefits: [],
            applicationDeadline: null,
            travelRequirements: null,
            noticePeriod: null,
            additionalRequirements: [],
          },
        },
        modelName: 'gemini-2.5-flash',
        processingMs: 90,
        promptTokens: 100,
        completionTokens: 90,
        totalTokens: 190,
        retryCount: 0,
      })),
    };

    // Intentionally include hallucinated skill ("Rust") + unverified ("MongoDB") + fabricated metric ("99%")
    const mockResumeAi: ResumeGeneratorAiClient = {
      generateResumeContent: vi.fn(async () => ({
        content: {
          professionalSummary:
            'Backend Engineer with hands-on experience building TypeScript and PostgreSQL APIs.',
          skills: {
            programmingLanguages: ['TypeScript', 'Rust'],
            frameworks: [],
            databases: ['PostgreSQL', 'MongoDB'],
            developerTools: [],
            cloudTechnologies: [],
            otherTechnicalSkills: [],
            softSkills: [],
          },
          experience: [
            {
              company: 'Acme Corp',
              jobTitle: 'Software Engineer',
              employmentType: 'FULL_TIME',
              location: null,
              startDate: '2023-01',
              endDate: null,
              isCurrent: true,
              responsibilities: ['Reduced API latency by 99% using magic caching'],
              achievements: [],
              technologies: ['TypeScript'],
            },
          ],
          projects: [
            {
              name: 'Ledger API',
              description: 'Double-entry billing service built in TypeScript and PostgreSQL.',
              role: 'Author',
              technologies: ['TypeScript', 'PostgreSQL'],
              achievements: [],
              githubUrl: null,
              liveUrl: null,
            },
          ],
        },
        modelName: 'gemini-2.5-flash',
        processingMs: 250,
        promptTokens: 320,
        completionTokens: 210,
        totalTokens: 530,
        retryCount: 0,
      })),
    };

    const app = createApp(prisma, {
      jobAnalysis: { aiClient: mockAnalysisAi },
      resumeGenerator: {
        aiClient: mockResumeAi,
        storage: memoryStorage,
        pdfRenderer: mockPdfRenderer,
      },
    });

    const tokenA = await registerUser(app, 'Alice Dev', 'alice@example.com');
    const tokenB = await registerUser(app, 'Bob Other', 'bob@example.com');

    // Templates endpoint returns all 4 built-in templates
    const tplRes = await request(app)
      .get('/api/v1/resume-generator/templates')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(tplRes.body.data.templates.map((t: any) => t.templateKey)).toEqual([
      'ats-classic',
      'modern-professional',
      'minimal',
      'developer',
    ]);

    // Seed verified candidate data + 1 UNVERIFIED skill (MongoDB)
    await request(app).post('/api/v1/skills').set('Authorization', `Bearer ${tokenA}`).send({
      name: 'TypeScript', category: 'PROGRAMMING_LANGUAGE', level: 'ADVANCED', isVerified: true,
    }).expect(201);
    await request(app).post('/api/v1/skills').set('Authorization', `Bearer ${tokenA}`).send({
      name: 'PostgreSQL', category: 'DATABASE', level: 'INTERMEDIATE', isVerified: true,
    }).expect(201);
    await request(app).post('/api/v1/skills').set('Authorization', `Bearer ${tokenA}`).send({
      name: 'MongoDB', category: 'DATABASE', level: 'BEGINNER', isVerified: false,
    }).expect(201);

    await request(app).post('/api/v1/experience').set('Authorization', `Bearer ${tokenA}`).send({
      company: 'Acme Corp',
      jobTitle: 'Software Engineer',
      employmentType: 'FULL_TIME',
      startDate: '2023-01-01',
      isCurrent: true,
      responsibilities: ['Built REST APIs using TypeScript and PostgreSQL.'],
      technologies: ['TypeScript', 'PostgreSQL'],
    }).expect(201);

    await request(app).post('/api/v1/projects').set('Authorization', `Bearer ${tokenA}`).send({
      name: 'Ledger API',
      description: 'Billing service built in TypeScript and PostgreSQL.',
      technologies: ['TypeScript', 'PostgreSQL'],
      githubUrl: 'https://github.com/alice/ledger-api',
    }).expect(201);

    await request(app).post('/api/v1/education').set('Authorization', `Bearer ${tokenA}`).send({
      institution: 'State University',
      degree: 'B.S.',
      specialization: 'Computer Science',
      startYear: 2019,
      endYear: 2023,
    }).expect(201);

    // Create job & confirm generation requires Phase 4 analysis first
    const jobRes = await request(app).post('/api/v1/jobs/manual').set('Authorization', `Bearer ${tokenA}`).send({
      title: 'Backend Engineer',
      companyName: 'CloudScale',
      description: 'TypeScript, PostgreSQL backend role. Rust is a bonus.',
    }).expect(201);
    const jobId = jobRes.body.data.id as string;

    const guardErr = await request(app)
      .post('/api/v1/resume-generator/generate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ jobId, templateKey: 'ats-classic' })
      .expect(400);
    expect(guardErr.body.error.code).toBe('JOB_ANALYSIS_REQUIRED');

    await request(app).post(`/api/v1/jobs/${jobId}/analyze`).set('Authorization', `Bearer ${tokenA}`).expect(200);

    // Generate tailored resume
    const genRes = await request(app)
      .post('/api/v1/resume-generator/generate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ jobId, templateKey: 'developer' })
      .expect(201);

    const resume = genRes.body.data;
    expect(resume.currentVersion).toBe(1);
    expect(resume.template.templateKey).toBe('developer');

    // Factuality guard stripped Rust + unverified MongoDB, and rejected fabricated 99% latency bullet!
    expect(resume.content.skills.programmingLanguages).toEqual(['TypeScript']);
    expect(resume.content.skills.databases).toEqual(['PostgreSQL']);
    expect(resume.content.experience[0].responsibilities).toEqual([
      'Built REST APIs using TypeScript and PostgreSQL.',
    ]);
    expect(resume.validationWarnings.length).toBeGreaterThanOrEqual(3);

    // Deterministic ATS report reflects 2/3 keywords (TypeScript + PostgreSQL matched; Rust missing from profile)
    expect(resume.atsReport.requiredSkillCoveragePercent).toBe(100);
    expect(resume.atsReport.keywordCoveragePercent).toBe(67);
    expect(resume.atsReport.missingProfileKeywords).toContain('Rust');
    expect(resume.atsReport.disclaimer).toMatch(/commercial ATS/i);

    // All 4 templates render XSS-safe HTML cleanly without script execution
    for (const tplKey of ['ats-classic', 'modern-professional', 'minimal', 'developer'] as const) {
      const html = renderResumeHtml(
        {
          ...resume.content,
          professionalSummary: '<script>alert("xss")</script> Safe summary.',
        },
        tplKey
      );
      expect(html).not.toContain('<script>');
      expect(html).toContain('&lt;script&gt;');
      expect(html).toContain('Alice Dev');
    }

    // Editing content creates version 2 in history & updates template
    const updatedRes = await request(app)
      .put(`/api/v1/generated-resumes/${resume.id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'CloudScale Backend Resume',
        templateKey: 'modern-professional',
        content: {
          ...resume.content,
          professionalSummary: 'Edited tailored summary highlighting TypeScript and PostgreSQL.',
        },
      })
      .expect(200);
    expect(updatedRes.body.data.currentVersion).toBe(2);
    expect(updatedRes.body.data.template.templateKey).toBe('modern-professional');

    const histRes = await request(app)
      .get(`/api/v1/generated-resumes/${resume.id}/history`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(histRes.body.data.history).toHaveLength(2);

    // Export PDF to private storage — internal filePath must NEVER leak in API response
    const exportRes = await request(app)
      .post(`/api/v1/generated-resumes/${resume.id}/export-pdf`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(201);
    expect(exportRes.body.data.fileFormat).toBe('PDF');
    expect(exportRes.body.data.filePath).toBeUndefined();

    // Authorized PDF download streams bytes
    const dlRes = await request(app)
      .get(`/api/v1/generated-resumes/${resume.id}/exports/${exportRes.body.data.id}/download`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(dlRes.headers['content-type']).toContain('application/pdf');

    // Dashboard live count reflects generated resume
    const dashRes = await request(app)
      .get('/api/v1/dashboard/overview')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(dashRes.body.data.stats.resumesGenerated).toBe(1);

    // Tenant isolation: Bob cannot read, update, export, download, or delete Alice's resume
    await request(app).get(`/api/v1/generated-resumes/${resume.id}`).set('Authorization', `Bearer ${tokenB}`).expect(404);
    await request(app).put(`/api/v1/generated-resumes/${resume.id}`).set('Authorization', `Bearer ${tokenB}`).send({ title: 'Hacked' }).expect(404);
    await request(app).post(`/api/v1/generated-resumes/${resume.id}/export-pdf`).set('Authorization', `Bearer ${tokenB}`).expect(404);
    await request(app).get(`/api/v1/generated-resumes/${resume.id}/exports/${exportRes.body.data.id}/download`).set('Authorization', `Bearer ${tokenB}`).expect(404);
    await request(app).delete(`/api/v1/generated-resumes/${resume.id}`).set('Authorization', `Bearer ${tokenB}`).expect(404);
  });
});
