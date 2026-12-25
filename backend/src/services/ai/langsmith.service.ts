import crypto from 'node:crypto';
import { getEnv } from '../../config/env';
import { logger } from '../../config/logger';

export interface ExtractionTraceEvent {
  workflowName: string;
  modelName: string;
  processingMs: number;
  status: 'success' | 'failure' | 'ocr_required' | 'validation_failed';
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
  validationFailureCount?: number;
  validationFields?: string[];
  errorCode?: string;
  userId: string;
  tenantId: string;
  fileType: 'PDF' | 'DOCX';
  rawTextLength: number;
}

function pseudonymize(value: string): string {
  return crypto.createHash('sha256').update(`jobpilot:${value}`).digest('hex').slice(0, 16);
}

/**
 * Optional, privacy-safe LangSmith tracing service.
 * NEVER logs full resume text, emails, phones, passwords, private file URLs, or raw PII.
 * Fails gracefully so AI extraction continues working even if LangSmith is unreachable.
 */
export class LangSmithTracingService {
  private getProjectName(): string {
    const env = getEnv();
    return env.NODE_ENV === 'production'
      ? env.LANGSMITH_PROJECT_PROD
      : env.LANGSMITH_PROJECT_DEV;
  }

  async recordExtractionRun(event: ExtractionTraceEvent): Promise<string | null> {
    const env = getEnv();
    if (!env.LANGSMITH_TRACING || !env.LANGSMITH_API_KEY) {
      return null;
    }

    const runId = crypto.randomUUID();
    const now = new Date();
    const startTime = new Date(now.getTime() - Math.max(0, event.processingMs)).toISOString();
    const endTime = now.toISOString();
    const endpoint = env.LANGSMITH_ENDPOINT.replace(/\/$/, '');

    // Strictly sanitized inputs/outputs — NO resume text, NO PII.
    const payload = {
      id: runId,
      name: event.workflowName,
      run_type: 'llm',
      session_name: this.getProjectName(),
      start_time: startTime,
      end_time: endTime,
      inputs: {
        fileType: event.fileType,
        rawTextLength: event.rawTextLength,
        model: event.modelName,
      },
      outputs:
        event.status === 'success'
          ? {
              status: event.status,
              promptTokens: event.promptTokens ?? null,
              completionTokens: event.completionTokens ?? null,
              totalTokens: event.totalTokens ?? null,
            }
          : undefined,
      error: event.status !== 'success' ? event.errorCode ?? event.status : undefined,
      extra: {
        metadata: {
          environment: env.NODE_ENV,
          modelName: event.modelName,
          processingMs: event.processingMs,
          status: event.status,
          userHash: pseudonymize(event.userId),
          tenantHash: pseudonymize(event.tenantId),
          promptTokens: event.promptTokens ?? null,
          completionTokens: event.completionTokens ?? null,
          totalTokens: event.totalTokens ?? null,
          validationFailureCount: event.validationFailureCount ?? 0,
          validationFields: event.validationFields ?? [],
        },
      },
    };

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`${endpoint}/runs`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': env.LANGSMITH_API_KEY,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) {
        logger.warn('LangSmith trace submission returned non-OK status', {
          status: res.status,
          workflow: event.workflowName,
        });
        return null;
      }

      return runId;
    } catch {
      logger.warn('LangSmith tracing unavailable; continuing without trace', {
        workflow: event.workflowName,
      });
      return null;
    }
  }
}
