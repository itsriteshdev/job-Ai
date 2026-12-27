import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { resetEnvCache } from '../src/config/env';
import {
  compareNormalizedSkills,
  normalizeSkill,
} from '../src/modules/job-matching/skillNormalization';
import type { JobAnalysisAiClient } from '../src/modules/job-analysis/jobAnalysis.types';
import { createInMemoryPrisma } from './helpers/inMemoryPrisma';

describe('Phase 5: Skill Normalization Taxonomy & AI Skill Matching Engine', () => {
  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
    process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-that-is-longer-than-32-chars';
    process.env.CORS_ALLOWED_ORIGINS = 'http://localhost:5173';
    process.env.BCRYPT_SALT_ROUNDS = '10';
    process.env.USE_EMBEDDING_MATCHING = 'false';
    resetEnvCache();
  });

  async function registerUser(app: ReturnType<typeof createApp>, name: string, email: string) {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ name, email, password: 'StrongPassword1', confirmPassword: 'StrongPassword1' })
      .expect(201);
    return res.body.data.accessToken as string;
  }

  it('normalizes valid synonyms accurately and strictly prevents false-positive confusions', () => {
    // Valid equivalences
    expect(compareNormalizedSkills(normalizeSkill('JavaScript'), normalizeSkill('JS'))?.status).toBe('MATCHED');
    expect(compareNormalizedSkills(normalizeSkill('TypeScript'), normalizeSkill('TS'))?.status).toBe('MATCHED');
    expect(compareNormalizedSkills(normalizeSkill('PostgreSQL'), normalizeSkill('Postgres'))?.status).toBe('MATCHED');
    expect(compareNormalizedSkills(normalizeSkill('React.js'), normalizeSkill('React'))?.status).toBe('MATCHED');
    expect(compareNormalizedSkills(normalizeSkill('Node.js'), normalizeSkill('Node'))?.status).toBe('MATCHED');
    expect(
      compareNormalizedSkills(normalizeSkill('Structured Query Language'), normalizeSkill('SQL'))?.status
    ).toBe('MATCHED');

    // Negative confusion guards MUST return null
    expect(compareNormalizedSkills(normalizeSkill('Java'), normalizeSkill('JavaScript'))).toBeNull();
    expect(compareNormalizedSkills(normalizeSkill('React'), normalizeSkill('Angular'))).toBeNull();
    expect(compareNormalizedSkills(normalizeSkill('MySQL'), normalizeSkill('MongoDB'))).toBeNull();

    // Spring Boot vs Spring Framework -> PARTIAL (related, NOT identical!)
    const springMatch = compareNormalizedSkills(
      normalizeSkill('Spring Boot'),
      normalizeSkill('Spring Framework')
    );
    expect(springMatch?.status).toBe('PARTIAL');
    expect(springMatch?.matchMethod).toBe('TAXONOMY_RELATED');

    // HTML is NOT a programming language
    expect(normalizeSkill('HTML').category).not.toBe('PROGRAMMING_LANGUAGE');
    expect(normalizeSkill('HTML').category).toBe('TECHNOLOGY');
  });

  it('matches verified skills only, excludes unverified skills, scores partial/missing gaps, updates dashboard, and enforces tenant isolation', async () => {
    const { prisma } = createInMemoryPrisma();
    const mockAnalysisAi: JobAnalysisAiClient = {
      analyzeJobDescription: vi.fn(async () => ({
        data: {
          basicInfo: {
            jobTitle: 'Full-Stack Engineer',
            companyName: 'NovaTech',
            jobCategory: 'Engineering',
            department: 'Product',
            employmentType: 'FULL_TIME',
            remoteType: 'REMOTE',
            jobLocation: 'Remote',
          },
          summary: 'Build React and Node.js products backed by PostgreSQL.',
          technicalSkills: [
            { skillName: 'JavaScript', category: 'PROGRAMMING_LANGUAGE', requirementType: 'MANDATORY', importance: 'HIGH', evidence: 'Strong JS' },
            { skillName: 'PostgreSQL', category: 'DATABASE', requirementType: 'MANDATORY', importance: 'HIGH', evidence: 'Postgres required' },
            { skillName: 'Java', category: 'PROGRAMMING_LANGUAGE', requirementType: 'MANDATORY', importance: 'MEDIUM', evidence: 'Java required' },
            { skillName: 'Spring Boot', category: 'FRAMEWORK', requirementType: 'PREFERRED', importance: 'MEDIUM', evidence: 'Spring Boot preferred' },
            { skillName: 'MongoDB', category: 'DATABASE', requirementType: 'PREFERRED', importance: 'LOW', evidence: 'MongoDB nice to have' },
            { skillName: 'Docker', category: 'DEVELOPER_TOOL', requirementType: 'PREFERRED', importance: 'MEDIUM', evidence: 'Docker containers' },
          ],
          softSkills: [
            { skillName: 'Communication', category: 'SOFT_SKILL', requirementType: 'MANDATORY', importance: 'MEDIUM', evidence: 'Strong communication' },
          ],
          education: {
            minimumEducation: "Bachelor's degree",
            requiredDegree: "Bachelor's degree in CS",
            preferredDegree: null,
            specializations: ['Computer Science'],
            certifications: ['AWS Solutions Architect'],
            otherEligibility: [],
            evidence: 'BS CS required',
          },
          experience: {
            experienceMin: 2,
            experienceMax: 5,
            fresherEligible: false,
            internshipEligible: null,
            industryExperience: '2+ years experience',
            projectExperience: null,
            evidence: '2+ years',
          },
          responsibilities: ['Build APIs'],
          qualifications: [{ description: '2+ years', isMandatory: true, evidence: '2+ years' }],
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
        processingMs: 120,
        promptTokens: 200,
        completionTokens: 150,
        totalTokens: 350,
        retryCount: 0,
      })),
    };

    const app = createApp(prisma, { jobAnalysis: { aiClient: mockAnalysisAi } });
    const tokenA = await registerUser(app, 'Alice', 'alice@example.com');
    const tokenB = await registerUser(app, 'Bob', 'bob@example.com');

    // Candidate profile (verified vs UNVERIFIED skills!)
    await request(app).post('/api/v1/skills').set('Authorization', `Bearer ${tokenA}`).send({
      name: 'JS', category: 'PROGRAMMING_LANGUAGE', level: 'ADVANCED', isVerified: true,
    }).expect(201);
    await request(app).post('/api/v1/skills').set('Authorization', `Bearer ${tokenA}`).send({
      name: 'Postgres', category: 'DATABASE', level: 'ADVANCED', isVerified: true,
    }).expect(201);
    await request(app).post('/api/v1/skills').set('Authorization', `Bearer ${tokenA}`).send({
      name: 'Spring Framework', category: 'FRAMEWORK', level: 'INTERMEDIATE', isVerified: true,
    }).expect(201);
    await request(app).post('/api/v1/skills').set('Authorization', `Bearer ${tokenA}`).send({
      name: 'Communication', category: 'SOFT_SKILL', level: 'ADVANCED', isVerified: true,
    }).expect(201);
    // UNVERIFIED skill (MongoDB) MUST NOT count!
    await request(app).post('/api/v1/skills').set('Authorization', `Bearer ${tokenA}`).send({
      name: 'MongoDB', category: 'DATABASE', level: 'BEGINNER', isVerified: false,
    }).expect(201);

    await request(app).post('/api/v1/education').set('Authorization', `Bearer ${tokenA}`).send({
      institution: 'MIT', degree: 'B.S.', specialization: 'Computer Science', startYear: 2018, endYear: 2022,
    }).expect(201);

    await request(app).post('/api/v1/experience').set('Authorization', `Bearer ${tokenA}`).send({
      company: 'Acme', jobTitle: 'Software Engineer', employmentType: 'FULL_TIME',
      startDate: '2022-01-01', isCurrent: true, technologies: ['JS', 'Postgres'],
    }).expect(201);

    await request(app).post('/api/v1/projects').set('Authorization', `Bearer ${tokenA}`).send({
      name: 'Cloud Deployer', description: 'Containerized deployment pipeline.', technologies: ['Docker', 'Postgres'],
    }).expect(201);

    await request(app).post('/api/v1/certifications').set('Authorization', `Bearer ${tokenA}`).send({
      name: 'AWS Solutions Architect', issuingOrganization: 'AWS', issueDate: '2024-01-01',
    }).expect(201);

    // Create & analyze job
    const jobRes = await request(app).post('/api/v1/jobs/manual').set('Authorization', `Bearer ${tokenA}`).send({
      title: 'Full-Stack Engineer',
      companyName: 'NovaTech',
      description: 'Strong JS, Postgres, Java required. Spring Boot, MongoDB, Docker preferred. BS CS, 2+ years.',
    }).expect(201);
    const jobId = jobRes.body.data.id as string;

    // Matching before Phase 4 analysis must fail clearly
    const beforeErr = await request(app)
      .post(`/api/v1/jobs/${jobId}/match`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(400);
    expect(beforeErr.body.error.code).toBe('JOB_ANALYSIS_REQUIRED');

    await request(app).post(`/api/v1/jobs/${jobId}/analyze`).set('Authorization', `Bearer ${tokenA}`).expect(200);

    // Run matching!
    const matchRes = await request(app)
      .post(`/api/v1/jobs/${jobId}/match`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);

    const match = matchRes.body.data;
    expect(match.overallScore).toBeGreaterThan(50);
    expect(match.overallScore).toBeLessThanOrEqual(100);
    expect(match.certificationBonus).toBe(5);
    expect(match.educationScore).toBe(100);
    expect(match.experienceScore).toBe(100);
    expect(match.confidenceLevel).toBe('HIGH');

    const bySkill = new Map<string, any>(match.skills.map((s: any) => [s.jobSkillName, s]));
    expect(bySkill.get('JavaScript').status).toBe('MATCHED');
    expect(bySkill.get('JavaScript').matchMethod).toBe('SYNONYM');
    expect(bySkill.get('PostgreSQL').status).toBe('MATCHED');
    expect(bySkill.get('Java').status).toBe('MISSING'); // NOT confused with JS!
    expect(bySkill.get('Spring Boot').status).toBe('PARTIAL'); // Related to Spring Framework!
    expect(bySkill.get('MongoDB').status).toBe('MISSING'); // Unverified MongoDB excluded!
    expect(bySkill.get('Docker').status).toBe('PARTIAL'); // Found in verified project technologies!
    expect(bySkill.get('Docker').matchMethod).toBe('PROJECT_EVIDENCE');

    // Dashboard reflects live matchedJobs & jobMatchSummary
    const dash = await request(app).get('/api/v1/dashboard/overview').set('Authorization', `Bearer ${tokenA}`).expect(200);
    expect(dash.body.data.stats.matchedJobs).toBe(1);
    expect(dash.body.data.jobMatchSummary.averageScore).toBe(match.overallScore);

    // Tenant isolation: Bob cannot access Alice's match report
    await request(app)
      .get(`/api/v1/matches/${match.id}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(404);
    await request(app)
      .get(`/api/v1/jobs/${jobId}/match`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(404);
  });
});
