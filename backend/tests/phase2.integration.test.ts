import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { resetEnvCache } from '../src/config/env';
import { LocalPrivateStorageService } from '../src/services/storage/privateStorage.service';
import type { ResumeAiExtractor } from '../src/services/ai/geminiExtraction.service';
import { LangSmithTracingService } from '../src/services/ai/langsmith.service';
import { createInMemoryPrisma } from './helpers/inMemoryPrisma';

// Mock pdf-parse/lib/pdf-parse.js and mammoth deterministically for unit/integration tests
vi.mock('pdf-parse/lib/pdf-parse.js', () => ({
  default: vi.fn(async (buf: Buffer) => {
    const content = buf.toString('utf8');
    if (content.includes('SCANNED_IMAGE_ONLY')) {
      return { text: '   \n  ' };
    }
    return {
      text: 'Alex Morgan\nalex@example.com\n+1 555-234-5678\nSenior Full-Stack Engineer skilled in TypeScript, React, Node.js, and PostgreSQL. Stanford University BS Computer Science 2018-2022.',
    };
  }),
}));

vi.mock('mammoth', () => ({
  default: {
    extractRawText: vi.fn(async () => ({
      value:
        'Jordan Lee\njordan@example.com\nBackend Engineer with Node.js, Express, Prisma, Docker, and Kubernetes experience across fintech systems.',
    })),
  },
}));

describe('Phase 2: Candidate Intelligence, Resume Parsing, AI Extraction & Isolation', () => {
  let tmpStorageDir: string;

  beforeEach(async () => {
    tmpStorageDir = await fs.mkdtemp(path.join(os.tmpdir(), 'jobpilot-test-storage-'));
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
    process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-that-is-longer-than-32-chars';
    process.env.CORS_ALLOWED_ORIGINS = 'http://localhost:5173';
    process.env.BCRYPT_SALT_ROUNDS = '10';
    process.env.LANGSMITH_TRACING = 'false';
    resetEnvCache();
  });

  const makeMockAi = (): ResumeAiExtractor => ({
    extractStructuredResume: vi.fn(async () => ({
      data: {
        personalInfo: {
          fullName: 'Alex Morgan',
          email: 'alex@example.com',
          phone: '+1 555-234-5678',
          location: 'San Francisco, CA',
          linkedin: 'https://linkedin.com/in/alexmorgan',
          github: 'https://github.com/alexmorgan',
          portfolio: '',
        },
        professionalSummary: 'Full-stack engineer building secure multi-tenant SaaS applications.',
        skills: [
          { name: 'TypeScript', category: 'PROGRAMMING_LANGUAGE' },
          { name: 'React', category: 'FRAMEWORK' },
          { name: 'PostgreSQL', category: 'DATABASE' },
        ],
        education: [
          {
            institution: 'Stanford University',
            degree: 'B.S.',
            specialization: 'Computer Science',
            startYear: '2018',
            endYear: '2022',
            grade: '3.9',
          },
        ],
        experience: [
          {
            company: 'Acme Corp',
            role: 'Software Engineer',
            startDate: '2022-06-01',
            endDate: '',
            responsibilities: ['Built REST APIs with Express and Prisma'],
          },
        ],
        projects: [
          {
            name: 'JobPilot AI',
            description: 'Multi-tenant career intelligence platform.',
            technologies: ['React', 'Node.js', 'PostgreSQL'],
            githubUrl: 'https://github.com/alexmorgan/jobpilot-ai',
          },
        ],
        certifications: [
          {
            name: 'AWS Solutions Architect',
            issuingOrganization: 'Amazon Web Services',
            issueDate: '2024-01-15',
            credentialId: 'AWS-123',
            credentialUrl: '',
          },
        ],
      },
      modelName: 'gemini-2.5-flash',
      processingMs: 420,
      promptTokens: 310,
      completionTokens: 245,
      totalTokens: 555,
    })),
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
      tenant: res.body.data.tenant as { id: string },
    };
  }

  it('manages candidate profile, education, skills (deduped), experience, projects (reorder), certifications, and completion', async () => {
    const { prisma } = createInMemoryPrisma();
    const app = createApp(prisma, {
      resumes: {
        storage: new LocalPrivateStorageService(tmpStorageDir),
        aiExtractor: makeMockAi(),
        tracer: new LangSmithTracingService(),
      },
    });

    const user = await registerUser(app, 'Alex Morgan', 'alex@example.com');

    // Invalid URL rejected
    await request(app)
      .put('/api/v1/profile')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ name: 'Alex Morgan', linkedinUrl: 'not-a-url' })
      .expect(422);

    // Valid personal info + summary
    const profileRes = await request(app)
      .put('/api/v1/profile')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({
        name: 'Alex Morgan',
        phone: '+1 555-234-5678',
        location: 'San Francisco, CA',
        headline: 'Full-Stack Engineer',
        linkedinUrl: 'https://linkedin.com/in/alexmorgan',
        githubUrl: 'https://github.com/alexmorgan',
        professionalSummary:
          'Senior full-stack engineer focused on TypeScript, React, Node.js, and PostgreSQL SaaS platforms.',
      })
      .expect(200);
    expect(profileRes.body.data.completion.percentage).toBe(25); // 15% personal + 10% summary

    // Education
    const eduRes = await request(app)
      .post('/api/v1/education')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({
        institution: 'Stanford University',
        degree: 'B.S.',
        specialization: 'Computer Science',
        startYear: 2018,
        endYear: 2022,
        grade: '3.9',
      })
      .expect(201);
    expect(eduRes.body.data.institution).toBe('Stanford University');

    // Skills (verified & unverified + deduplication check)
    await request(app)
      .post('/api/v1/skills')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ name: 'TypeScript', category: 'PROGRAMMING_LANGUAGE', level: 'ADVANCED', isVerified: true })
      .expect(201);

    await request(app)
      .post('/api/v1/skills')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ name: 'typescript', category: 'PROGRAMMING_LANGUAGE', level: 'EXPERT' })
      .expect(409);

    await request(app)
      .post('/api/v1/skills')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ name: 'React', category: 'FRAMEWORK', level: 'ADVANCED', isVerified: true })
      .expect(201);

    // Unverified skill MUST NOT count toward completion
    await request(app)
      .post('/api/v1/skills')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ name: 'Rust', category: 'PROGRAMMING_LANGUAGE', level: 'BEGINNER', isVerified: false })
      .expect(201);

    const midCompletion = await request(app)
      .get('/api/v1/profile/completion')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .expect(200);
    // 15 (personal) + 10 (summary) + 15 (edu) + 14 (2 verified skills, Rust excluded!) = 54
    expect(midCompletion.body.data.percentage).toBe(54);

    // Add 3rd verified skill
    await request(app)
      .post('/api/v1/skills')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ name: 'PostgreSQL', category: 'DATABASE', level: 'ADVANCED', isVerified: true })
      .expect(201);

    // Experience (internship)
    await request(app)
      .post('/api/v1/experience')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({
        company: 'Acme Inc',
        jobTitle: 'Backend Intern',
        employmentType: 'INTERNSHIP',
        startDate: '2021-06-01',
        endDate: '2021-09-01',
        responsibilities: ['Built REST endpoints'],
        technologies: ['Node.js', 'Express'],
      })
      .expect(201);

    // Projects + reorder
    const p1 = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ name: 'Alpha', description: 'First project description', technologies: ['React'] })
      .expect(201);
    const p2 = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ name: 'Beta', description: 'Second project description', technologies: ['Node.js'] })
      .expect(201);

    const reordered = await request(app)
      .patch('/api/v1/projects/reorder')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ orderedIds: [p2.body.data.id, p1.body.data.id] })
      .expect(200);
    expect(reordered.body.data.projects[0].id).toBe(p2.body.data.id);

    // Certification
    await request(app)
      .post('/api/v1/certifications')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({
        name: 'AWS Certified Developer',
        issuingOrganization: 'Amazon Web Services',
        issueDate: '2024-03-01',
      })
      .expect(201);

    const fullCompletion = await request(app)
      .get('/api/v1/profile/completion')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .expect(200);
    expect(fullCompletion.body.data.percentage).toBe(100);
  });

  it('validates PDF/DOCX uploads, rejects unsupported types, detects scanned PDFs, runs AI extraction & user confirmation, and enforces tenant isolation', async () => {
    const { prisma } = createInMemoryPrisma();
    const mockAi = makeMockAi();
    const app = createApp(prisma, {
      resumes: {
        storage: new LocalPrivateStorageService(tmpStorageDir),
        aiExtractor: mockAi,
        tracer: new LangSmithTracingService(),
      },
    });

    const userA = await registerUser(app, 'Alex Morgan', 'alex@example.com');
    const userB = await registerUser(app, 'Jordan Lee', 'jordan@example.com');

    // Reject unsupported file type
    await request(app)
      .post('/api/v1/resumes/upload')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .attach('file', Buffer.from('hello world'), { filename: 'malware.exe', contentType: 'application/octet-stream' })
      .expect(400);

    // Reject spoofed PDF magic bytes
    await request(app)
      .post('/api/v1/resumes/upload')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .attach('file', Buffer.from('NOT_A_PDF'), { filename: 'fake.pdf', contentType: 'application/pdf' })
      .expect(400);

    // Upload valid PDF
    const validPdf = Buffer.from('%PDF-1.4\nSample Resume Content for Alex Morgan');
    const pdfRes = await request(app)
      .post('/api/v1/resumes/upload')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .field('title', 'Alex Resume 2026')
      .attach('file', validPdf, { filename: 'alex_resume.pdf', contentType: 'application/pdf' })
      .expect(201);

    const resumeAId = pdfRes.body.data.id as string;
    expect(pdfRes.body.data.isPrimary).toBe(true);
    expect(pdfRes.body.data).not.toHaveProperty('storageKey'); // Never expose storageKey!

    // Upload valid DOCX
    const validDocx = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('docx-content')]);
    const docxRes = await request(app)
      .post('/api/v1/resumes/upload')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .attach('file', validDocx, {
        filename: 'alex_resume.docx',
        contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      })
      .expect(201);
    expect(docxRes.body.data.fileType).toBe('DOCX');
    expect(docxRes.body.data.isPrimary).toBe(false);

    // User B MUST NOT access, download, extract, or delete User A's resume
    await request(app)
      .get(`/api/v1/resumes/${resumeAId}`)
      .set('Authorization', `Bearer ${userB.accessToken}`)
      .expect(404);
    await request(app)
      .get(`/api/v1/resumes/${resumeAId}/download`)
      .set('Authorization', `Bearer ${userB.accessToken}`)
      .expect(404);
    await request(app)
      .post(`/api/v1/resumes/${resumeAId}/extract`)
      .set('Authorization', `Bearer ${userB.accessToken}`)
      .expect(404);
    await request(app)
      .delete(`/api/v1/resumes/${resumeAId}`)
      .set('Authorization', `Bearer ${userB.accessToken}`)
      .expect(404);

    // Scanned PDF triggers OCR_REQUIRED and does NOT update profile
    const scannedPdf = Buffer.from('%PDF-1.4\nSCANNED_IMAGE_ONLY');
    const scannedRes = await request(app)
      .post('/api/v1/resumes/upload')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .attach('file', scannedPdf, { filename: 'scanned.pdf', contentType: 'application/pdf' })
      .expect(201);

    const ocrErr = await request(app)
      .post(`/api/v1/resumes/${scannedRes.body.data.id}/extract`)
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .expect(422);
    expect(ocrErr.body.error.code).toBe('OCR_REQUIRED');

    // Run AI extraction on valid PDF (keeps draft separate from verified profile!)
    const extractRes = await request(app)
      .post(`/api/v1/resumes/${resumeAId}/extract`)
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .expect(200);
    expect(extractRes.body.data.status).toBe('COMPLETED');
    expect(extractRes.body.data.aiModel).toBe('gemini-2.5-flash');

    // Skills MUST still be empty until user confirms
    const skillsBefore = await request(app)
      .get('/api/v1/skills')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .expect(200);
    expect(skillsBefore.body.data.skills).toHaveLength(0);

    // Confirm reviewed extraction
    const confirmRes = await request(app)
      .post(`/api/v1/resumes/${resumeAId}/confirm-extraction`)
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .send({
        personalInfo: {
          fullName: 'Alex Morgan',
          phone: '+1 555-234-5678',
          location: 'San Francisco, CA',
          linkedinUrl: 'https://linkedin.com/in/alexmorgan',
        },
        professionalSummary: 'Full-stack engineer building secure multi-tenant SaaS applications.',
        skills: [
          { name: 'TypeScript', category: 'PROGRAMMING_LANGUAGE', include: true },
          { name: 'React', category: 'FRAMEWORK', include: true },
          { name: 'PostgreSQL', category: 'DATABASE', include: true },
        ],
        education: [
          {
            institution: 'Stanford University',
            degree: 'B.S.',
            specialization: 'Computer Science',
            startYear: 2018,
            endYear: 2022,
            grade: '3.9',
            include: true,
          },
        ],
        experience: [
          {
            company: 'Acme Corp',
            jobTitle: 'Software Engineer',
            startDate: '2022-06-01',
            responsibilities: ['Built REST APIs with Express and Prisma'],
            include: true,
          },
        ],
        projects: [
          {
            name: 'JobPilot AI',
            description: 'Multi-tenant career intelligence platform.',
            technologies: ['React', 'Node.js', 'PostgreSQL'],
            githubUrl: 'https://github.com/alexmorgan/jobpilot-ai',
            include: true,
          },
        ],
        certifications: [
          {
            name: 'AWS Solutions Architect',
            issuingOrganization: 'Amazon Web Services',
            issueDate: '2024-01-15',
            include: true,
          },
        ],
      })
      .expect(200);
    expect(confirmRes.body.data.summary.skillsSaved).toBe(3);

    // Verified skills are now saved and profile completion reflects them
    const skillsAfter = await request(app)
      .get('/api/v1/skills')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .expect(200);
    expect(skillsAfter.body.data.skills).toHaveLength(3);
    expect(skillsAfter.body.data.skills.every((s: any) => s.isVerified)).toBe(true);

    // User A can download their own private PDF
    const downloadRes = await request(app)
      .get(`/api/v1/resumes/${resumeAId}/download`)
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .expect(200);
    expect(downloadRes.headers['content-disposition']).toMatch(/attachment;/);
    expect(downloadRes.headers['x-content-type-options']).toBe('nosniff');
  });
});
