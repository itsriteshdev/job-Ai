import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  FlaskConical,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { aiEvaluationApi, observabilityApi } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/apiClient';
import { formatRelativeDate } from '@/lib/utils';
import type { AIExecutionStatus, AIWorkflowType } from '@/types/api';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const WORKFLOW_LABELS: Record<AIWorkflowType, string> = {
  RESUME_EXTRACTION: 'Resume Extraction',
  JOB_ANALYSIS: 'JD Analyzer',
  SKILL_MATCHING: 'Skill Matching',
  RESUME_GENERATION: 'Resume Generator',
};

function statusBadgeVariant(status: AIExecutionStatus) {
  if (status === 'SUCCESS') return 'success' as const;
  if (status === 'OCR_REQUIRED' || status === 'TIMEOUT' || status === 'RATE_LIMITED') {
    return 'warning' as const;
  }
  return 'destructive' as const;
}

export function AiObservabilityPage() {
  const queryClient = useQueryClient();
  const [workflowFilter, setWorkflowFilter] = useState<AIWorkflowType | ''>('');
  const [statusFilter, setStatusFilter] = useState<AIExecutionStatus | ''>('');
  const [page, setPage] = useState(1);

  const overviewQuery = useQuery({
    queryKey: ['observability', 'overview', workflowFilter],
    queryFn: () =>
      observabilityApi.getOverview(workflowFilter ? { workflowType: workflowFilter } : undefined),
  });

  const metricsQuery = useQuery({
    queryKey: ['observability', 'metrics', workflowFilter],
    queryFn: () =>
      observabilityApi.getMetrics(workflowFilter ? { workflowType: workflowFilter } : undefined),
  });

  const workflowsQuery = useQuery({
    queryKey: ['observability', 'workflows'],
    queryFn: observabilityApi.getWorkflows,
  });

  const executionsQuery = useQuery({
    queryKey: ['observability', 'executions', workflowFilter, statusFilter, page],
    queryFn: () =>
      observabilityApi.getExecutions({
        workflowType: workflowFilter || undefined,
        status: statusFilter || undefined,
        page,
        limit: 12,
      }),
  });

  const datasetsQuery = useQuery({
    queryKey: ['ai-evaluation', 'datasets'],
    queryFn: aiEvaluationApi.listDatasets,
  });

  const evalRunsQuery = useQuery({
    queryKey: ['ai-evaluation', 'runs'],
    queryFn: aiEvaluationApi.listRuns,
  });

  const runEvalMutation = useMutation({
    mutationFn: (datasetName?: string) => aiEvaluationApi.run(datasetName),
    onSuccess: (runs) => {
      void queryClient.invalidateQueries({ queryKey: ['ai-evaluation', 'runs'] });
      void queryClient.invalidateQueries({ queryKey: ['observability'] });
      toast.success(`Completed ${runs.length} synthetic evaluation run(s).`);
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Evaluation run failed')),
  });

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['observability'] });
    void queryClient.invalidateQueries({ queryKey: ['ai-evaluation'] });
  };

  const overview = overviewQuery.data;
  const integration = overview?.integration;
  const timeSeries = metricsQuery.data?.timeSeries ?? [];
  const workflows = workflowsQuery.data?.workflows ?? [];
  const errorFrequency = workflowsQuery.data?.errorFrequency ?? [];
  const executions = executionsQuery.data?.executions ?? [];
  const pagination = executionsQuery.data?.pagination;

  if (overviewQuery.isError) {
    return (
      <Card className="border-red-200 bg-red-50/40">
        <CardContent className="space-y-3 py-12 text-center">
          <AlertTriangle className="mx-auto h-8 w-8 text-red-500" />
          <h2 className="text-base font-semibold text-navy-900">Access Restricted</h2>
          <p className="text-sm text-navy-600">
            {getApiErrorMessage(overviewQuery.error, 'Administrator access is required.')}
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in-up">
      <PageHeader
        title="AI Observability & Evaluations"
        description="Real-time LangSmith tracing status, privacy-safe execution metrics, error monitoring, and synthetic evaluation datasets across all AI workflows."
        badge={<Badge variant="success">Phase 7 Active</Badge>}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={refreshAll}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
            {integration?.projectUrl && (
              <Button size="sm" asChild>
                <a href={integration.projectUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open LangSmith
                </a>
              </Button>
            )}
          </div>
        }
      />

      {/* F. LangSmith Integration Status */}
      <Card className="border-indigo-200/70 bg-gradient-to-r from-indigo-50/60 via-white to-white">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-navy-900">LangSmith Integration</h2>
                <Badge
                  variant={
                    integration?.status === 'CONNECTED'
                      ? 'success'
                      : integration?.status === 'DISCONNECTED'
                        ? 'warning'
                        : 'secondary'
                  }
                >
                  {integration?.status ?? 'LOADING'}
                </Badge>
              </div>
              <p className="text-xs text-navy-600">
                Project:{' '}
                <span className="font-mono font-medium text-navy-900">
                  {integration?.activeProject ?? '—'}
                </span>{' '}
                · Environment: <span className="font-medium">{integration?.environment ?? '—'}</span>{' '}
                · PII redaction: <span className="font-medium text-emerald-700">Enabled</span>
              </p>
              {integration?.lastSuccessfulTraceAt && (
                <p className="text-[11px] text-navy-500">
                  Last successful trace: {formatRelativeDate(integration.lastSuccessfulTraceAt)}
                </p>
              )}
              {integration?.lastError && (
                <p className="text-[11px] text-red-600">
                  Last integration error: {integration.lastError}
                </p>
              )}
            </div>
          </div>

          <p className="text-[11px] text-navy-500">
            API credentials remain strictly server-side and are never sent to the browser.
          </p>
        </CardContent>
      </Card>

      {/* A. Overview KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {[
          { label: 'Total AI Requests', value: overview?.totalRequests ?? 0, icon: Activity },
          { label: 'Successful', value: overview?.successfulRequests ?? 0, icon: CheckCircle2 },
          { label: 'Failed / Blocked', value: overview?.failedRequests ?? 0, icon: XCircle },
          {
            label: 'Average Latency',
            value:
              overview?.averageLatencyMs !== null && overview?.averageLatencyMs !== undefined
                ? `${overview.averageLatencyMs} ms`
                : 'N/A',
            icon: Clock,
          },
          {
            label: 'Reported Tokens',
            value:
              (overview?.tokenReportedRequests ?? 0) > 0
                ? overview!.totalTokensReported.toLocaleString()
                : 'Unavailable',
            icon: ShieldCheck,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-navy-500">
                  <span>{card.label}</span>
                  <Icon className="h-4 w-4 text-indigo-500" />
                </div>
                <p className="mt-2 text-2xl font-bold text-navy-900">{card.value}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* B. Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Request Volume &amp; Outcome Over Time</CardTitle>
            <CardDescription className="text-xs">
              Actual provider-recorded executions per UTC day.
            </CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {timeSeries.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-navy-400">
                No AI executions recorded yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={timeSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="successCount" name="Succeeded" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="failureCount" name="Failed" fill="#ef4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Reported Token Usage &amp; Latency</CardTitle>
            <CardDescription className="text-xs">
              Only counts tokens actually reported by the model provider (never estimated).
            </CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {timeSeries.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-navy-400">
                No token telemetry recorded yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={timeSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="totalTokens" name="Tokens" stroke="#4f46e5" strokeWidth={2} />
                  <Line type="monotone" dataKey="avgLatencyMs" name="Avg Latency (ms)" stroke="#0ea5e9" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* C. Workflow Monitoring Table + Error Frequency */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-sm">Workflow Monitoring</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-navy-200 text-navy-500">
                <tr>
                  <th className="py-2 pr-3 font-semibold">Workflow</th>
                  <th className="py-2 pr-3 font-semibold">Total</th>
                  <th className="py-2 pr-3 font-semibold">Success</th>
                  <th className="py-2 pr-3 font-semibold">Failed</th>
                  <th className="py-2 pr-3 font-semibold">Avg Latency</th>
                  <th className="py-2 font-semibold">Last Executed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {workflows.map((wf) => (
                  <tr key={wf.workflowType}>
                    <td className="py-2.5 pr-3 font-medium text-navy-900">
                      {WORKFLOW_LABELS[wf.workflowType]}
                    </td>
                    <td className="py-2.5 pr-3">{wf.totalExecutions}</td>
                    <td className="py-2.5 pr-3 text-emerald-700">{wf.successfulExecutions}</td>
                    <td className="py-2.5 pr-3 text-red-600">{wf.failedExecutions}</td>
                    <td className="py-2.5 pr-3">
                      {wf.averageLatencyMs !== null ? `${wf.averageLatencyMs} ms` : '—'}
                    </td>
                    <td className="py-2.5 text-navy-500">
                      {wf.lastExecutedAt ? formatRelativeDate(wf.lastExecutedAt) : 'Never'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Error Frequency</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {errorFrequency.length === 0 ? (
              <p className="text-navy-400">No workflow errors recorded.</p>
            ) : (
              errorFrequency.map((e) => (
                <div
                  key={e.category}
                  className="flex items-center justify-between rounded-lg bg-red-50/70 px-3 py-2"
                >
                  <span className="font-mono text-[11px] text-red-900">{e.category}</span>
                  <Badge variant="destructive">{e.count}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* D. Recent AI Executions */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-sm">Recent AI Executions</CardTitle>
            <CardDescription className="text-xs">
              Anonymized execution metadata (pseudonymous user hashes, zero prompts or PII).
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={workflowFilter}
              onChange={(e) => {
                setWorkflowFilter(e.target.value as AIWorkflowType | '');
                setPage(1);
              }}
              className="h-8 rounded-md border border-navy-200 bg-white px-2.5 text-xs"
            >
              <option value="">All Workflows</option>
              {(Object.keys(WORKFLOW_LABELS) as AIWorkflowType[]).map((k) => (
                <option key={k} value={k}>
                  {WORKFLOW_LABELS[k]}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as AIExecutionStatus | '');
                setPage(1);
              }}
              className="h-8 rounded-md border border-navy-200 bg-white px-2.5 text-xs"
            >
              <option value="">All Statuses</option>
              {['SUCCESS', 'FAILED', 'VALIDATION_FAILED', 'TIMEOUT', 'RATE_LIMITED', 'OCR_REQUIRED'].map(
                (st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                )
              )}
            </select>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {executions.length === 0 ? (
            <p className="py-6 text-center text-xs text-navy-400">
              No matching AI executions found.
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-navy-200 text-navy-500">
                <tr>
                  <th className="py-2 pr-3 font-semibold">Execution ID</th>
                  <th className="py-2 pr-3 font-semibold">Workflow</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 pr-3 font-semibold">Model</th>
                  <th className="py-2 pr-3 font-semibold">Duration</th>
                  <th className="py-2 pr-3 font-semibold">Tokens</th>
                  <th className="py-2 pr-3 font-semibold">Error</th>
                  <th className="py-2 font-semibold">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {executions.map((ex) => (
                  <tr key={ex.id}>
                    <td className="py-2 pr-3 font-mono text-[11px] text-navy-600">
                      {ex.id.slice(0, 8)}
                    </td>
                    <td className="py-2 pr-3 font-medium text-navy-900">
                      {WORKFLOW_LABELS[ex.workflowType]}
                    </td>
                    <td className="py-2 pr-3">
                      <Badge variant={statusBadgeVariant(ex.status)}>{ex.status}</Badge>
                    </td>
                    <td className="py-2 pr-3 font-mono text-[11px]">{ex.modelName}</td>
                    <td className="py-2 pr-3">{ex.durationMs} ms</td>
                    <td className="py-2 pr-3">
                      {ex.tokenUsageAvailable ? ex.totalTokens?.toLocaleString() : 'N/A'}
                    </td>
                    <td className="py-2 pr-3 font-mono text-[11px] text-red-600">
                      {ex.errorCategory ?? '—'}
                    </td>
                    <td className="py-2 text-navy-500">{formatRelativeDate(ex.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {pagination && pagination.totalPages > 1 && (
            <div className="mt-4 flex items-center justify-end gap-2 text-xs">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <span>
                Page {page} of {pagination.totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* E. AI Evaluation Datasets & Runs */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm">
              <FlaskConical className="h-4 w-4 text-indigo-600" />
              Synthetic AI Evaluation Suite
            </CardTitle>
            <CardDescription className="text-xs">
              Uses synthetic examples only (zero real candidate PII). Scores reflect deterministic
              rubric pass rates, not production accuracy percentages.
            </CardDescription>
          </div>
          <Button
            size="sm"
            disabled={runEvalMutation.isPending}
            onClick={() => runEvalMutation.mutate(undefined)}
          >
            {runEvalMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            Run All Evaluations
          </Button>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-3 md:grid-cols-2">
            {(datasetsQuery.data ?? []).map((ds) => (
              <div
                key={ds.datasetName}
                className="flex flex-col justify-between gap-3 rounded-xl border border-navy-200 p-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-navy-900">
                      {ds.datasetName}
                    </span>
                    <Badge variant="outline">{ds.caseCount} cases</Badge>
                    <Badge variant="secondary">Synthetic</Badge>
                  </div>
                  <p className="text-xs text-navy-600">{ds.description}</p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="self-start"
                  disabled={runEvalMutation.isPending}
                  onClick={() => runEvalMutation.mutate(ds.datasetName)}
                >
                  <Play className="h-3 w-3" />
                  Run Dataset
                </Button>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-navy-500">
              Latest Evaluation Runs
            </h4>
            {(evalRunsQuery.data ?? []).length === 0 ? (
              <p className="text-xs text-navy-400">
                No evaluation runs yet. Click &ldquo;Run All Evaluations&rdquo; above.
              </p>
            ) : (
              <div className="space-y-2">
                {(evalRunsQuery.data ?? []).slice(0, 8).map((run) => (
                  <div
                    key={run.id}
                    className="flex flex-col gap-2 rounded-lg border border-navy-200/80 bg-navy-50/40 p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-navy-900">
                          {run.datasetName}
                        </span>
                        <Badge variant={run.failedCases === 0 ? 'success' : 'destructive'}>
                          {run.evaluationScore}% ({run.metricLabel})
                        </Badge>
                      </div>
                      <p className="text-navy-500">
                        {run.passedCases}/{run.totalCases} passed · {run.failedCases} failed ·{' '}
                        {formatRelativeDate(run.startedAt)}
                      </p>
                    </div>
                    <Badge variant="outline">{run.environment}</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
