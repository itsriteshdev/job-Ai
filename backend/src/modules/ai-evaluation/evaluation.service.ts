import type { PrismaClient } from '@prisma/client';
import { getEnv } from '../../config/env';
import { ApiError } from '../../utils/apiError';
import {
  resolveLangSmithProjectName,
  sharedLangSmithTracer,
} from '../../services/ai/langsmith.service';
import { EVALUATION_DATASETS } from './evaluation.datasets';

export class AiEvaluationService {
  constructor(private readonly prisma: PrismaClient) {}

  listDatasets() {
    return EVALUATION_DATASETS.map((d) => ({
      datasetName: d.datasetName,
      workflowType: d.workflowType,
      description: d.description,
      metricLabel: d.metricLabel,
      syntheticOnly: d.syntheticOnly,
      caseCount: d.cases.length,
      cases: d.cases.map((c) => ({
        caseKey: c.caseKey,
        caseName: c.caseName,
        description: c.description,
      })),
    }));
  }

  async runEvaluation(tenantId: string, userId: string, datasetName?: string) {
    const targets = datasetName
      ? EVALUATION_DATASETS.filter((d) => d.datasetName === datasetName)
      : EVALUATION_DATASETS;

    if (targets.length === 0) {
      throw ApiError.notFound('Evaluation dataset not found.', 'EVALUATION_DATASET_NOT_FOUND');
    }

    const env = getEnv();
    const langsmithProject = resolveLangSmithProjectName();
    const runs = [];

    for (const dataset of targets) {
      const runRecord = await this.prisma.aIEvaluationRun.create({
        data: {
          tenantId,
          triggeredByUserId: userId,
          datasetName: dataset.datasetName,
          workflowType: dataset.workflowType,
          status: 'RUNNING',
          totalCases: dataset.cases.length,
          passedCases: 0,
          failedCases: 0,
          evaluationScore: 0,
          metricLabel: dataset.metricLabel,
          langsmithProject,
          environment: env.NODE_ENV,
        },
      });

      let passedCases = 0;
      let failedCases = 0;
      const resultRows = [];

      for (const tc of dataset.cases) {
        const started = Date.now();
        try {
          const checks = await tc.run();
          const allPassed = checks.every((c) => c.passed);
          const score =
            checks.length > 0
              ? Math.round((checks.filter((c) => c.passed).length / checks.length) * 100) / 100
              : 0;
          if (allPassed) passedCases += 1;
          else failedCases += 1;

          const row = await this.prisma.aIEvaluationResult.create({
            data: {
              runId: runRecord.id,
              caseKey: tc.caseKey,
              caseName: tc.caseName,
              passed: allPassed,
              score,
              checks: checks as any,
              failureDetails: allPassed
                ? null
                : checks
                    .filter((c) => !c.passed)
                    .map((c) => `${c.name}: ${c.detail}`)
                    .join('; '),
              durationMs: Math.max(1, Date.now() - started),
            },
          });
          resultRows.push(row);
        } catch (err: any) {
          failedCases += 1;
          const row = await this.prisma.aIEvaluationResult.create({
            data: {
              runId: runRecord.id,
              caseKey: tc.caseKey,
              caseName: tc.caseName,
              passed: false,
              score: 0,
              checks: [] as any,
              failureDetails: err?.message ?? 'Evaluation case threw an unexpected error.',
              durationMs: Math.max(1, Date.now() - started),
            },
          });
          resultRows.push(row);
        }
      }

      const evaluationScore =
        dataset.cases.length > 0
          ? Math.round((passedCases / dataset.cases.length) * 1000) / 10
          : 0;

      // Record sanitized evaluation summary trace in LangSmith (no PII!)
      const langsmithRunId = await sharedLangSmithTracer.recordWorkflowTrace({
        workflowType: dataset.workflowType,
        workflowName: `eval_${dataset.datasetName}`,
        workflowVersion: '7.0.0',
        provider: 'synthetic-eval-runner',
        modelName: 'deterministic-rubric',
        status: failedCases === 0 ? 'SUCCESS' : 'FAILED',
        durationMs: resultRows.reduce((s, r) => s + r.durationMs, 0),
        userId,
        tenantId,
        metadata: {
          datasetName: dataset.datasetName,
          totalCases: dataset.cases.length,
          passedCases,
          failedCases,
          evaluationScore,
          syntheticOnly: true,
        },
      });

      const completedRun = await this.prisma.aIEvaluationRun.update({
        where: { id: runRecord.id },
        data: {
          status: 'COMPLETED',
          passedCases,
          failedCases,
          evaluationScore,
          langsmithRunId,
          completedAt: new Date(),
        },
        include: { results: true },
      });

      runs.push(completedRun);
    }

    return runs;
  }

  async listRuns(tenantId: string) {
    return this.prisma.aIEvaluationRun.findMany({
      where: { tenantId },
      orderBy: { startedAt: 'desc' },
      take: 30,
      include: { results: true },
    });
  }

  async getRunById(id: string, tenantId: string) {
    const run = await this.prisma.aIEvaluationRun.findFirst({
      where: { id, tenantId },
      include: { results: true },
    });
    if (!run) {
      throw ApiError.notFound('AI evaluation run not found.');
    }
    return run;
  }
}
