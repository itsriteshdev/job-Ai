import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { resetEnvCache } from '../src/config/env';
import {
  pseudonymizeId,
  redactSensitiveData,
} from '../src/modules/observability/redactor';
import { LangSmithTracingService } from '../src/services/ai/langsmith.service';
import { createInMemoryPrisma } from './helpers/inMemoryPrisma';

describe('Phase 7: LangSmith Integration, AI Observability, Privacy Redaction & Evaluation', () => {
  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
    process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-that-is-longer-than-32-chars';
    process.env.CORS_ALLOWED_ORIGINS = 'http://localhost:5173';
    process.env.BCRYPT_SALT_ROUNDS = '10';
    process.env.LANGSMITH_TRACING = 'false';
    delete process.env.LANGSMITH_API_KEY;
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

  it('redacts sensitive keys, PII, API keys, and tokens cleanly before tracing', () => {
    const raw = {
      email: 'alice@example.com',
      phone: '+1 (555) 123-4567',
      password: 'SuperSecretPassword!',
      apiKey: 'lsv2_pt_abc123456',
      resumeText: 'Confidential resume body...',
      jobDescription: 'Full JD...',
      note: 'Contact john.doe@corp.org or call 555-987-6543 using Bearer eyJhbGciOiJIUzI1NiJ9.abc.xyz',
      safeCount: 4,
    };

    const redacted = redactSensitiveData(raw) as Record<string, any>;
    expect(redacted.email).toBe('[REDACTED]');
    expect(redacted.phone).toBe('[REDACTED]');
    expect(redacted.password).toBe('[REDACTED]');
    expect(redacted.apiKey).toBe('[REDACTED]');
    expect(redacted.resumeText).toBe('[REDACTED]');
    expect(redacted.jobDescription).toBe('[REDACTED]');
    expect(redacted.note).not.toContain('john.doe@corp.org');
    expect(redacted.note).not.toContain('555-987-6543');
    expect(redacted.note).not.toContain('eyJhbGciOiJIUzI1NiJ9');
    expect(redacted.safeCount).toBe(4);

    // Pseudonymous IDs are deterministic and never expose raw UUIDs
    const hash1 = pseudonymizeId('user-uuid-1');
    const hash2 = pseudonymizeId('user-uuid-1');
    expect(hash1).toBe(hash2);
    expect(hash1).not.toContain('user-uuid-1');
  });

  it('records execution metrics (success/failure/null tokens), runs synthetic evaluations, hides API keys, enforces admin-only & tenant isolation', async () => {
    const { prisma } = createInMemoryPrisma();
    const app = createApp(prisma);

    const alice = await registerUser(app, 'Alice Owner', 'alice@example.com');
    const bob = await registerUser(app, 'Bob Owner', 'bob@example.com');

    // Add a regular MEMBER to Alice's workspace to verify admin-only access control
    const member = await registerUser(app, 'Eve Member', 'eve@example.com');
    await prisma.tenantMember.create({
      data: {
        userId: member.userId,
        tenantId: alice.tenantId,
        role: 'MEMBER',
      },
    });

    // Regular MEMBER MUST be blocked from observability and evaluation endpoints
    await request(app)
      .get('/api/v1/observability/overview')
      .set('Authorization', `Bearer ${member.accessToken}`)
      .set('X-Tenant-Id', alice.tenantId)
      .expect(403);
    await request(app)
      .post('/api/v1/ai-evaluation/run')
      .set('Authorization', `Bearer ${member.accessToken}`)
      .set('X-Tenant-Id', alice.tenantId)
      .send({})
      .expect(403);

    // Record traces via unified LangSmithTracingService (gracefully works without API key)
    const tracer = new LangSmithTracingService(prisma);
    await tracer.recordJobAnalysisRun({
      modelName: 'gemini-2.5-flash',
      processingMs: 420,
      status: 'success',
      promptTokens: 300,
      completionTokens: 150,
      totalTokens: 450,
      retryCount: 0,
      userId: alice.userId,
      tenantId: alice.tenantId,
      jobId: 'job-1',
      descriptionLength: 1200,
    });
    await tracer.recordExtractionRun({
      workflowName: 'resume_structured_extraction',
      modelName: 'gemini-2.5-flash',
      processingMs: 210,
      status: 'validation_failed',
      errorCode: 'AI_VALIDATION_FAILED',
      userId: alice.userId,
      tenantId: alice.tenantId,
      fileType: 'PDF',
      rawTextLength: 850,
    });

    // Overview returns exact counts & reported-only tokens (no fabricated token counts!)
    const ov = await request(app)
      .get('/api/v1/observability/overview')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(200);
    expect(ov.body.data.totalRequests).toBe(2);
    expect(ov.body.data.successfulRequests).toBe(1);
    expect(ov.body.data.failedRequests).toBe(1);
    expect(ov.body.data.successRatePercent).toBe(50);
    expect(ov.body.data.totalTokensReported).toBe(450);
    expect(ov.body.data.tokenReportedRequests).toBe(1);
    expect(ov.body.data.integration.status).toBe('NOT_CONFIGURED');
    expect(JSON.stringify(ov.body.data)).not.toContain('LANGSMITH_API_KEY');

    // Executions list marks unavailable token usage honestly
    const exRes = await request(app)
      .get('/api/v1/observability/executions')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(200);
    expect(exRes.body.data.executions).toHaveLength(2);
    const failedExec = exRes.body.data.executions.find((e: any) => e.status === 'VALIDATION_FAILED');
    expect(failedExec.tokenUsageAvailable).toBe(false);
    expect(failedExec.totalTokens).toBeNull();
    expect(failedExec.errorCategory).toBe('VALIDATION_FAILURE');

    // Workflows summary & error frequency
    const wfRes = await request(app)
      .get('/api/v1/observability/workflows')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(200);
    expect(wfRes.body.data.workflows).toHaveLength(4);
    expect(wfRes.body.data.errorFrequency[0].category).toBe('VALIDATION_FAILURE');

    // Metrics rollups
    const metricsRes = await request(app)
      .get('/api/v1/observability/metrics')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(200);
    expect(metricsRes.body.data.timeSeries).toHaveLength(1);
    expect(metricsRes.body.data.byModel[0].totalTokens).toBe(450);

    // Run ALL 4 synthetic evaluation datasets
    const dsRes = await request(app)
      .get('/api/v1/ai-evaluation/datasets')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(200);
    expect(dsRes.body.data.datasets).toHaveLength(4);

    const evalRes = await request(app)
      .post('/api/v1/ai-evaluation/run')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({})
      .expect(201);
    expect(evalRes.body.data.runs).toHaveLength(4);
    for (const run of evalRes.body.data.runs) {
      expect(run.evaluationScore).toBe(100);
      expect(run.metricLabel).toBe('Synthetic Rubric Pass Rate');
    }

    // Strict tenant isolation: Bob cannot see Alice's execution metadata or evaluation runs
    await request(app)
      .get(`/api/v1/observability/executions/${failedExec.id}`)
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .expect(404);
    await request(app)
      .get(`/api/v1/ai-evaluation/runs/${evalRes.body.data.runs[0].id}`)
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .expect(404);
  });
});
