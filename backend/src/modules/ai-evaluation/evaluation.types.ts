import type { AIWorkflowType } from '@prisma/client';

export interface EvaluationCheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

export interface EvaluationTestCase {
  caseKey: string;
  caseName: string;
  description: string;
  run: () => Promise<EvaluationCheckResult[]> | EvaluationCheckResult[];
}

export interface EvaluationDataset {
  datasetName: string;
  workflowType: AIWorkflowType;
  description: string;
  metricLabel: string;
  syntheticOnly: true;
  cases: EvaluationTestCase[];
}
