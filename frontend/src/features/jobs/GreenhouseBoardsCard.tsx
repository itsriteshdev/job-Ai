import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { jobSourcesApi } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/apiClient';
import { formatRelativeDate } from '@/lib/utils';
import type { GreenhouseBoardTestResult } from '@/types/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function GreenhouseBoardsCard() {
  const queryClient = useQueryClient();
  const [companyName, setCompanyName] = useState('');
  const [boardToken, setBoardToken] = useState('');
  const [testResult, setTestResult] = useState<GreenhouseBoardTestResult | null>(null);

  const boardsQuery = useQuery({
    queryKey: ['greenhouse-boards'],
    queryFn: jobSourcesApi.listGreenhouseBoards,
  });

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['greenhouse-boards'] });
    void queryClient.invalidateQueries({ queryKey: ['job-sources'] });
    void queryClient.invalidateQueries({ queryKey: ['jobs'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard', 'overview'] });
  };

  const testMutation = useMutation({
    mutationFn: () => jobSourcesApi.testGreenhouseBoard(boardToken),
    onSuccess: (res) => {
      setTestResult(res);
      if (res.valid) {
        toast.success(`Valid board "${res.boardToken}" (${res.jobCount} sample job(s) fetched)`);
      } else {
        toast.error(res.error ?? 'Board token validation failed');
      }
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const addMutation = useMutation({
    mutationFn: () =>
      jobSourcesApi.addGreenhouseBoard({
        companyName,
        boardToken,
        validateLive: true,
      }),
    onSuccess: (board) => {
      setCompanyName('');
      setBoardToken('');
      setTestResult(null);
      refreshAll();
      toast.success(`Added Greenhouse board for ${board.companyName}`);
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to add board')),
  });

  const toggleMutation = useMutation({
    mutationFn: (id: string) => jobSourcesApi.toggleGreenhouseBoard(id),
    onSuccess: () => {
      refreshAll();
      toast.success('Board status updated');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => jobSourcesApi.deleteGreenhouseBoard(id),
    onSuccess: () => {
      refreshAll();
      toast.success('Greenhouse board removed');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const syncBoardMutation = useMutation({
    mutationFn: (id: string) => jobSourcesApi.syncGreenhouseBoard(id),
    onSuccess: (sum) => {
      refreshAll();
      toast.success(
        `${sum.companyName}: ${sum.jobsCreated} created, ${sum.jobsUpdated} updated, ${sum.jobsDeactivated} expired`
      );
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Sync failed')),
  });

  const syncAllMutation = useMutation({
    mutationFn: jobSourcesApi.syncAllGreenhouseBoards,
    onSuccess: (res) => {
      refreshAll();
      toast.success(
        `Synced ${res.boardsSynced} board(s): ${res.succeeded} succeeded, ${res.failed} failed`
      );
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const boards = boardsQuery.data ?? [];

  return (
    <Card className="border-emerald-200/80 bg-gradient-to-br from-emerald-50/40 via-white to-white">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            Greenhouse Company Boards
            <Badge variant="success">Live Official API</Badge>
          </CardTitle>
          <CardDescription className="text-xs">
            Manage verified company Greenhouse board tokens (e.g. <code>airbnb</code>,{' '}
            <code>stripe</code>). Synced public jobs are shared across workspace users; saved jobs
            and matches remain private.
          </CardDescription>
        </div>
        {boards.some((b) => b.isActive) && (
          <Button
            variant="outline"
            size="sm"
            disabled={syncAllMutation.isPending}
            onClick={() => syncAllMutation.mutate()}
          >
            {syncAllMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Sync All Active
          </Button>
        )}
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Add & Test form */}
        <div className="grid gap-3 rounded-xl border border-navy-200/70 bg-white p-4 md:grid-cols-[1fr_1fr_auto_auto] md:items-end">
          <div className="space-y-1">
            <Label htmlFor="gh-company" className="text-xs">
              Company Name
            </Label>
            <Input
              id="gh-company"
              placeholder="e.g., Airbnb"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="gh-token" className="text-xs">
              Greenhouse Board Token
            </Label>
            <Input
              id="gh-token"
              placeholder="e.g., airbnb"
              value={boardToken}
              onChange={(e) => {
                setBoardToken(e.target.value);
                setTestResult(null);
              }}
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={!boardToken.trim() || testMutation.isPending}
            onClick={() => testMutation.mutate()}
          >
            {testMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Test Token
          </Button>
          <Button
            size="sm"
            disabled={!companyName.trim() || !boardToken.trim() || addMutation.isPending}
            onClick={() => addMutation.mutate()}
          >
            {addMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            Add Source
          </Button>
        </div>

        {testResult && (
          <div
            className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
              testResult.valid
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            {testResult.valid ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>
                  Token <strong>{testResult.boardToken}</strong> is valid
                  {testResult.sampleTitle ? ` — sample role: "${testResult.sampleTitle}"` : ' (0 open jobs currently)'}.
                </span>
              </>
            ) : (
              <>
                <XCircle className="h-4 w-4 text-red-600" />
                <span>{testResult.error}</span>
              </>
            )}
          </div>
        )}

        {/* Configured Boards List */}
        {boardsQuery.isLoading ? (
          <p className="py-4 text-center text-xs text-navy-500">Loading Greenhouse boards…</p>
        ) : boards.length === 0 ? (
          <p className="py-4 text-center text-xs text-navy-500">
            No Greenhouse company boards configured yet. Add one above to fetch live public jobs.
          </p>
        ) : (
          <div className="space-y-2.5">
            {boards.map((board) => (
              <div
                key={board.id}
                className="flex flex-col gap-3 rounded-xl border border-navy-200 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-navy-900">{board.companyName}</span>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {board.boardToken}
                    </Badge>
                    <Badge variant={board.isActive ? 'success' : 'secondary'}>
                      {board.isActive ? 'Active' : 'Paused'}
                    </Badge>
                    <Badge variant="outline">{board.activeJobCount} open job(s)</Badge>
                    {board.lastStatus === 'FAILED' && <Badge variant="destructive">Last Sync Failed</Badge>}
                  </div>
                  <p className="text-[11px] text-navy-500">
                    {board.lastSyncedAt
                      ? `Last synced ${formatRelativeDate(board.lastSyncedAt)}`
                      : 'Never synced'}
                    {board.lastError ? ` · Error: ${board.lastError}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={syncBoardMutation.isPending}
                    onClick={() => syncBoardMutation.mutate(board.id)}
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${syncBoardMutation.isPending ? 'animate-spin' : ''}`}
                    />
                    Sync Now
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleMutation.mutate(board.id)}
                  >
                    {board.isActive ? 'Pause' : 'Activate'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${board.companyName}`}
                    onClick={() => deleteMutation.mutate(board.id)}
                  >
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
