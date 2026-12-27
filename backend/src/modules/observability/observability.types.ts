import type { AIExecutionStatus, AIWorkflowType } from '@prisma/client';

export interface WorkflowSpanEvent {
  name: string;
  runType: 'chain' | 'llm' | 'tool';
  durationMs: number;
  inputs?: Record<string, unknown>;
  outputs?: Record<string, unknown>;
  error?: string;
}

export interface UnifiedWorkflowTraceInput {
  workflowType: AIWorkflowType;
  workflowName: string;
  workflowVersion: string;
  provider?: string;
  modelName: string;
  status: AIExecutionStatus;
  durationMs: number;
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
  errorCategory?: string | null;
  errorMessage?: string | null;
  userId: string;
  tenantId: string;
  metadata?: Record<string, unknown>;
  children?: WorkflowSpanEvent[];
}

export interface LangSmithIntegrationStatus {
  tracingEnabled: boolean;
  configured: boolean;
  connected: boolean;
  status: 'CONNECTED' | 'DISCONNECTED' | 'NOT_CONFIGURED';
  activeProject: string;
  environment: string;
  endpoint: string;
  projectUrl: string | null;
  lastSuccessfulTraceAt: string | null;
  lastError: string | null;
  lastErrorAt: string | null;
}

export interface ObservabilityOverviewDTO {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  successRatePercent: number | null;
  averageLatencyMs: number | null;
  totalTokensReported: number;
  tokenReportedRequests: number;
  averageTokensPerReportedRequest: number | null;
  integration: LangSmithIntegrationStatus;
}
