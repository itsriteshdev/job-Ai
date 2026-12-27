import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/AuthContext';
import { jobSourcesApi } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/apiClient';
import { formatRelativeDate } from '@/lib/utils';
import type { JobSourceStatus } from '@/types/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { GreenhouseBoardsCard } from './GreenhouseBoardsCard';

const STATUS_BADGE: Record<
  JobSourceStatus,
  { label: string; variant: 'success' | 'warning' | 'secondary' | 'destructive' }
> = {
  ACTIVE: { label: 'Active', variant: 'success' },
  NOT_CONFIGURED: { label: 'Not Configured', variant: 'warning' },
  UNSUPPORTED: { label: 'User-Submitted Only', variant: 'secondary' },
  PAUSED: { label: 'Paused', variant: 'secondary' },
  ERROR: { label: 'Error', variant: 'destructive' },
};

export function JobSourcesTab() {
  const { tenant } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = tenant?.role === 'OWNER' || tenant?.role === 'ADMIN';

  const sourcesQuery = useQuery({
    queryKey: ['job-sources'],
    queryFn: jobSourcesApi.list,
  });

  const logsQuery = useQuery({
    queryKey: ['job-sources', 'logs'],
    queryFn: jobSourcesApi.listLogs,
    enabled: isAdmin,
  });

  const syncMutation = useMutation({
    mutationFn: (id: string) => jobSourcesApi.sync(id),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['job-sources'] });
      void queryClient.invalidateQueries({ queryKey: ['jobs'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard', 'overview'] });
      toast.success(
        res.mode === 'bullmq'
          ? 'Sync queued on BullMQ worker'
          : `Sync completed: ${res.log.jobsCreated} created, ${res.log.duplicatesSkipped} duplicates skipped`
      );
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-xl border border-indigo-200/70 bg-indigo-50/50 p-4 text-xs leading-relaxed text-indigo-900">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
        <p>
          <span className="font-semibold">Compliance Policy:</span> JobPilot AI never uses
          unauthorized scraping, never bypasses CAPTCHAs or login walls, and never stores job-board
          passwords. Sources without official API credentials are transparently shown as{' '}
          <em>Not Configured</em> or <em>User-Submitted Only</em>.
        </p>
      </div>

      {isAdmin && <GreenhouseBoardsCard />}

      {sourcesQuery.isLoading ? (
        <Card>
          <CardContent className="flex items-center justify-center py-12 text-sm text-navy-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading sources…
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {(sourcesQuery.data ?? []).map((src) => {
            const meta = STATUS_BADGE[src.status];
            return (
              <Card key={src.id}>
                <CardContent className="flex h-full flex-col justify-between gap-3 p-5">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-navy-900">{src.displayName}</h3>
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                    </div>
                    <p className="text-xs text-navy-600">{src.description}</p>
                    <p className="text-[11px] text-navy-400">{src.statusMessage}</p>
                    {src.complianceNote && (
                      <p className="rounded-md bg-navy-50 px-2.5 py-1.5 text-[11px] text-navy-600">
                        {src.complianceNote}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-navy-100 pt-3 text-[11px] text-navy-500">
                    <span>
                      {src.lastSyncedAt
                        ? `Last synced ${formatRelativeDate(src.lastSyncedAt)}`
                        : 'Never synced'}
                    </span>
                    {isAdmin && src.canSync && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={syncMutation.isPending}
                        onClick={() => syncMutation.mutate(src.id)}
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${syncMutation.isPending ? 'animate-spin' : ''}`}
                        />
                        Sync Now
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {isAdmin && (
        <Card>
          <CardHeader>
            <CardTitle>Ingestion Logs</CardTitle>
            <CardDescription>Audit history of authorized background and inline syncs.</CardDescription>
          </CardHeader>
          <CardContent>
            {(logsQuery.data ?? []).length === 0 ? (
              <p className="py-4 text-center text-xs text-navy-500">
                No automated ingestion runs recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-navy-200 text-navy-500">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Source</th>
                      <th className="py-2 pr-4 font-medium">Status</th>
                      <th className="py-2 pr-4 font-medium">Found</th>
                      <th className="py-2 pr-4 font-medium">Created</th>
                      <th className="py-2 pr-4 font-medium">Duplicates</th>
                      <th className="py-2 font-medium">Started</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-navy-100">
                    {(logsQuery.data ?? []).map((log) => (
                      <tr key={log.id}>
                        <td className="py-2.5 pr-4 font-medium text-navy-900">{log.sourceName}</td>
                        <td className="py-2.5 pr-4">
                          <Badge
                            variant={
                              log.status === 'COMPLETED'
                                ? 'success'
                                : log.status === 'FAILED'
                                  ? 'destructive'
                                  : 'secondary'
                            }
                          >
                            {log.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 pr-4">{log.jobsFound}</td>
                        <td className="py-2.5 pr-4">{log.jobsCreated}</td>
                        <td className="py-2.5 pr-4">{log.duplicatesSkipped}</td>
                        <td className="py-2.5 text-navy-500">{formatRelativeDate(log.startedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
