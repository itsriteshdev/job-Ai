import type { AIExecutionStatus, AIWorkflowType, PrismaClient } from '@prisma/client';
import { ApiError } from '../../utils/apiError';
import { sharedLangSmithTracer } from '../../services/ai/langsmith.service';
import type { ObservabilityOverviewDTO } from './observability.types';

export interface ObservabilityFilters {
  from?: string;
  to?: string;
  workflowType?: AIWorkflowType;
  modelName?: string;
  status?: AIExecutionStatus;
  page?: number;
  limit?: number;
}

export class ObservabilityService {
  constructor(private readonly prisma: PrismaClient) {}

  private buildDateFilter(from?: string, to?: string) {
    const filter: { gte?: Date; lte?: Date } = {};
    if (from) {
      const d = new Date(from);
      if (!Number.isNaN(d.getTime())) filter.gte = d;
    }
    if (to) {
      const d = new Date(to);
      if (!Number.isNaN(d.getTime())) filter.lte = d;
    }
    return Object.keys(filter).length > 0 ? filter : undefined;
  }

  async getOverview(tenantId: string, filters?: ObservabilityFilters): Promise<ObservabilityOverviewDTO> {
    const createdAt = this.buildDateFilter(filters?.from, filters?.to);
    const executions = await this.prisma.aIWorkflowExecution.findMany({
      where: {
        tenantId,
        ...(filters?.workflowType ? { workflowType: filters.workflowType } : {}),
        ...(filters?.modelName ? { modelName: filters.modelName } : {}),
        ...(createdAt ? { createdAt } : {}),
      },
      select: {
        status: true,
        durationMs: true,
        totalTokens: true,
      },
    });

    const totalRequests = executions.length;
    const successfulRequests = executions.filter((e) => e.status === 'SUCCESS').length;
    const failedRequests = totalRequests - successfulRequests;
    const successRatePercent =
      totalRequests > 0 ? Math.round((successfulRequests / totalRequests) * 1000) / 10 : null;
    const averageLatencyMs =
      totalRequests > 0
        ? Math.round(executions.reduce((sum, e) => sum + e.durationMs, 0) / totalRequests)
        : null;

    // Never invent token usage — aggregate ONLY executions where provider reported actual usage
    const withTokens = executions.filter((e) => typeof e.totalTokens === 'number');
    const tokenReportedRequests = withTokens.length;
    const totalTokensReported = withTokens.reduce((sum, e) => sum + (e.totalTokens ?? 0), 0);
    const averageTokensPerReportedRequest =
      tokenReportedRequests > 0 ? Math.round(totalTokensReported / tokenReportedRequests) : null;

    return {
      totalRequests,
      successfulRequests,
      failedRequests,
      successRatePercent,
      averageLatencyMs,
      totalTokensReported,
      tokenReportedRequests,
      averageTokensPerReportedRequest,
      integration: sharedLangSmithTracer.getIntegrationStatus(),
    };
  }

  async getMetrics(tenantId: string, filters?: ObservabilityFilters) {
    const rows = await this.prisma.aIUsageMetric.findMany({
      where: {
        tenantId,
        ...(filters?.workflowType ? { workflowType: filters.workflowType } : {}),
        ...(filters?.modelName ? { modelName: filters.modelName } : {}),
      },
      orderBy: { dateBucket: 'asc' },
    });

    const filtered = rows.filter((r) => {
      if (filters?.from && r.dateBucket < filters.from.slice(0, 10)) return false;
      if (filters?.to && r.dateBucket > filters.to.slice(0, 10)) return false;
      return true;
    });

    const byDate = new Map<
      string,
      {
        date: string;
        totalRequests: number;
        successCount: number;
        failureCount: number;
        totalTokens: number;
        tokenReportedCount: number;
        avgLatencyMs: number;
        _durationSum: number;
      }
    >();

    const byModel = new Map<
      string,
      {
        modelName: string;
        totalRequests: number;
        successCount: number;
        failureCount: number;
        totalTokens: number;
        tokenReportedCount: number;
      }
    >();

    for (const r of filtered) {
      const existing = byDate.get(r.dateBucket) ?? {
        date: r.dateBucket,
        totalRequests: 0,
        successCount: 0,
        failureCount: 0,
        totalTokens: 0,
        tokenReportedCount: 0,
        avgLatencyMs: 0,
        _durationSum: 0,
      };
      existing.totalRequests += r.totalRequests;
      existing.successCount += r.successCount;
      existing.failureCount += r.failureCount;
      existing.totalTokens += r.totalTokens;
      existing.tokenReportedCount += r.tokenReportedCount;
      existing._durationSum += r.totalDurationMs;
      existing.avgLatencyMs =
        existing.totalRequests > 0 ? Math.round(existing._durationSum / existing.totalRequests) : 0;
      byDate.set(r.dateBucket, existing);

      const modelRow = byModel.get(r.modelName) ?? {
        modelName: r.modelName,
        totalRequests: 0,
        successCount: 0,
        failureCount: 0,
        totalTokens: 0,
        tokenReportedCount: 0,
      };
      modelRow.totalRequests += r.totalRequests;
      modelRow.successCount += r.successCount;
      modelRow.failureCount += r.failureCount;
      modelRow.totalTokens += r.totalTokens;
      modelRow.tokenReportedCount += r.tokenReportedCount;
      byModel.set(r.modelName, modelRow);
    }

    return {
      timeSeries: Array.from(byDate.values()).map(({ _durationSum: _, ...rest }) => rest),
      byModel: Array.from(byModel.values()),
    };
  }

  async getWorkflowSummary(tenantId: string) {
    const executions = await this.prisma.aIWorkflowExecution.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      select: {
        workflowType: true,
        workflowName: true,
        status: true,
        durationMs: true,
        errorCategory: true,
        createdAt: true,
      },
    });

    const workflowTypes: AIWorkflowType[] = [
      'RESUME_EXTRACTION',
      'JOB_ANALYSIS',
      'SKILL_MATCHING',
      'RESUME_GENERATION',
    ];

    const errorCounts = new Map<string, number>();
    const workflows = workflowTypes.map((wt) => {
      const items = executions.filter((e) => e.workflowType === wt);
      const total = items.length;
      const success = items.filter((e) => e.status === 'SUCCESS').length;
      const failed = total - success;
      const avgLatencyMs =
        total > 0 ? Math.round(items.reduce((s, e) => s + e.durationMs, 0) / total) : null;

      for (const e of items) {
        if (e.errorCategory) {
          errorCounts.set(e.errorCategory, (errorCounts.get(e.errorCategory) ?? 0) + 1);
        }
      }

      return {
        workflowType: wt,
        workflowName: items[0]?.workflowName ?? wt.toLowerCase(),
        totalExecutions: total,
        successfulExecutions: success,
        failedExecutions: failed,
        averageLatencyMs: avgLatencyMs,
        lastExecutedAt: items[0]?.createdAt ?? null,
      };
    });

    const errorFrequency = Array.from(errorCounts.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);

    return { workflows, errorFrequency };
  }

  async listExecutions(tenantId: string, filters: ObservabilityFilters) {
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 20;
    const createdAt = this.buildDateFilter(filters.from, filters.to);

    const where = {
      tenantId,
      ...(filters.workflowType ? { workflowType: filters.workflowType } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.modelName ? { modelName: filters.modelName } : {}),
      ...(createdAt ? { createdAt } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.aIWorkflowExecution.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          userHash: true,
          workflowType: true,
          workflowName: true,
          workflowVersion: true,
          status: true,
          provider: true,
          modelName: true,
          environment: true,
          durationMs: true,
          promptTokens: true,
          completionTokens: true,
          totalTokens: true,
          errorCategory: true,
          errorMessage: true,
          langsmithRunId: true,
          langsmithTraceUrl: true,
          createdAt: true,
        },
      }),
      this.prisma.aIWorkflowExecution.count({ where }),
    ]);

    return {
      executions: rows.map((r) => ({
        ...r,
        tokenUsageAvailable: r.totalTokens !== null,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getExecutionById(id: string, tenantId: string) {
    const row = await this.prisma.aIWorkflowExecution.findFirst({
      where: { id, tenantId },
      select: {
        id: true,
        userHash: true,
        workflowType: true,
        workflowName: true,
        workflowVersion: true,
        status: true,
        provider: true,
        modelName: true,
        environment: true,
        durationMs: true,
        promptTokens: true,
        completionTokens: true,
        totalTokens: true,
        errorCategory: true,
        errorMessage: true,
        langsmithRunId: true,
        langsmithTraceUrl: true,
        metadata: true,
        createdAt: true,
      },
    });
    if (!row) {
      throw ApiError.notFound('AI workflow execution record not found.');
    }
    return { ...row, tokenUsageAvailable: row.totalTokens !== null };
  }

  getIntegrationStatus() {
    return sharedLangSmithTracer.getIntegrationStatus();
  }
}
