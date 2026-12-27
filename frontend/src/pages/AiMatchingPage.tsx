import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileText,
  Info,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { toast } from 'sonner';
import { jobMatchingApi, resumeGeneratorApi } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/apiClient';
import { formatRelativeDate } from '@/lib/utils';
import type { JobMatchItem } from '@/types/api';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';

const BREAKDOWN_LABELS: Record<string, string> = {
  mandatoryTechnical: 'Mandatory Technical Skills',
  preferredTechnical: 'Preferred Technical Skills',
  softSkills: 'Soft Skills',
  experience: 'Experience Compatibility',
  education: 'Education Compatibility',
  projectRelevance: 'Project Relevance',
};

function scoreBadgeVariant(score: number): 'success' | 'default' | 'warning' | 'destructive' {
  if (score >= 75) return 'success';
  if (score >= 55) return 'default';
  if (score >= 35) return 'warning';
  return 'destructive';
}

export function AiMatchingPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [confidenceFilter, setConfidenceFilter] = useState('');
  const [selectedMatch, setSelectedMatch] = useState<JobMatchItem | null>(null);

  const matchesQuery = useQuery({
    queryKey: ['matches', search, confidenceFilter],
    queryFn: () =>
      jobMatchingApi.list({
        search: search || undefined,
        confidence: confidenceFilter || undefined,
      }),
  });

  const runAllMutation = useMutation({
    mutationFn: jobMatchingApi.runAll,
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['matches'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard', 'overview'] });
      toast.success(
        `Matched ${res.matchedCount} analyzed job(s)` +
          (res.skippedWithoutAnalysis > 0
            ? ` (${res.skippedWithoutAnalysis} skipped — run JD analysis first)`
            : '')
      );
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const generateResumeMutation = useMutation({
    mutationFn: (jobId: string) =>
      resumeGeneratorApi.generate({ jobId, templateKey: 'ats-classic' }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['generated-resumes'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard', 'overview'] });
      setSelectedMatch(null);
      toast.success('Tailored ATS resume generated!');
      navigate(`/dashboard/resumes/editor/${res.id}`);
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Resume generation failed')),
  });

  const matches = matchesQuery.data?.matches ?? [];
  const summary = matchesQuery.data?.summary;

  return (
    <div className="space-y-6 animate-fade-in-up">
      <PageHeader
        title="AI Matching"
        description="Transparent compatibility scores computed strictly from your verified profile, skills, education, experience, and projects."
        badge={<Badge variant="success">Phase 5 Active</Badge>}
        actions={
          <Button
            size="sm"
            disabled={runAllMutation.isPending}
            onClick={() => runAllMutation.mutate()}
          >
            {runAllMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Match Analyzed Jobs
          </Button>
        }
      />

      {/* Verified-data note */}
      <div className="flex items-start gap-3 rounded-xl border border-indigo-200/70 bg-indigo-50/50 px-4 py-3 text-xs text-indigo-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
        <p className="leading-relaxed">
          <span className="font-semibold">Verified-only scoring:</span> Match calculations use only
          user-verified skills and confirmed profile entries. Anti-confusion taxonomy prevents false
          matches (e.g., <em>Java ≠ JavaScript</em>, <em>React ≠ Angular</em>, <em>MySQL ≠ MongoDB</em>).
        </p>
      </div>

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Matched Jobs', value: summary?.totalMatched ?? 0, icon: Target },
          {
            label: 'Average Match Score',
            value: summary?.averageScore !== null && summary?.averageScore !== undefined ? `${summary.averageScore}%` : '—',
            icon: TrendingUp,
          },
          { label: 'High Matches (75%+)', value: summary?.highMatches ?? 0, icon: CheckCircle2 },
          { label: 'Needs Improvement (<50%)', value: summary?.lowMatches ?? 0, icon: AlertTriangle },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-navy-500">{kpi.label}</p>
                  <Icon className="h-4 w-4 text-indigo-600" />
                </div>
                <p className="mt-2.5 text-2xl font-bold text-navy-900">{kpi.value}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative max-w-xs flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
          <Input
            placeholder="Filter by role or company…"
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          value={confidenceFilter}
          onChange={(e) => setConfidenceFilter(e.target.value)}
          className="h-10 rounded-lg border border-navy-200 bg-white px-3 text-xs text-navy-800"
        >
          <option value="">All Confidence Levels</option>
          <option value="HIGH">High Confidence</option>
          <option value="MEDIUM">Medium Confidence</option>
          <option value="LOW">Low Confidence</option>
        </select>
      </div>

      {/* Matches List */}
      {matchesQuery.isLoading ? (
        <Card>
          <CardContent className="flex items-center justify-center py-12 text-sm text-navy-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading match reports…
          </CardContent>
        </Card>
      ) : matches.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <Sparkles className="mb-3 h-8 w-8 text-indigo-400" />
            <h2 className="text-base font-semibold text-navy-900">No job matches yet</h2>
            <p className="mt-1 max-w-md text-xs text-navy-500">
              Analyze a job description in Find Jobs (Phase 4), verify your skills in Profile
              (Phase 2), and click &ldquo;Match Analyzed Jobs&rdquo; above.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <Button variant="outline" size="sm" asChild>
                <Link to="/dashboard/profile?tab=skills">Verify Skills</Link>
              </Button>
              <Button size="sm" asChild>
                <Link to="/dashboard/jobs">Go to Find Jobs</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {matches.map((m) => {
            const matchedCount = m.skills.filter((s) => s.status === 'MATCHED').length;
            const partialCount = m.skills.filter((s) => s.status === 'PARTIAL').length;
            const missingCount = m.skills.filter((s) => s.status === 'MISSING').length;

            return (
              <Card key={m.id} className="transition-shadow hover:shadow-soft">
                <CardContent className="space-y-4 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <h3 className="text-base font-semibold text-navy-900">{m.job.title}</h3>
                      <p className="text-xs font-medium text-navy-600">
                        {m.job.companyName}
                        {m.job.location ? ` · ${m.job.location}` : ''}
                      </p>
                    </div>
                    <Badge variant={scoreBadgeVariant(m.overallScore)} className="text-sm font-bold">
                      {m.overallScore}%
                    </Badge>
                  </div>

                  <Progress value={m.overallScore} />

                  <div className="flex flex-wrap gap-2 text-xs">
                    <Badge variant="success">{matchedCount} Matched</Badge>
                    <Badge variant="warning">{partialCount} Partial</Badge>
                    <Badge variant="destructive">{missingCount} Missing</Badge>
                    <Badge variant="outline">Confidence: {m.confidenceLevel}</Badge>
                  </div>

                  <p className="line-clamp-2 text-xs text-navy-600">{m.explanation}</p>

                  <div className="flex items-center justify-between border-t border-navy-100 pt-3 text-[11px] text-navy-400">
                    <span>Matched {formatRelativeDate(m.matchedAt)}</span>
                    <div className="flex items-center gap-3">
                      <Link
                        to={`/dashboard/jobs/${m.jobId}/analysis`}
                        className="font-medium text-navy-600 hover:underline"
                      >
                        JD Analysis
                      </Link>
                      <button
                        type="button"
                        onClick={() => setSelectedMatch(m)}
                        className="font-semibold text-indigo-600 hover:underline"
                      >
                        View Report
                      </button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Detailed Match Report Modal */}
      <Dialog open={Boolean(selectedMatch)} onOpenChange={(o) => !o && setSelectedMatch(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          {selectedMatch && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
                  <div>
                    <DialogTitle>{selectedMatch.job.title}</DialogTitle>
                    <DialogDescription>{selectedMatch.job.companyName}</DialogDescription>
                  </div>
                  <Badge variant={scoreBadgeVariant(selectedMatch.overallScore)} className="px-3 py-1 text-base font-bold">
                    {selectedMatch.overallScore}% Match
                  </Badge>
                </div>
              </DialogHeader>

              <div className="space-y-5 py-2">
                <p className="rounded-lg border border-indigo-100 bg-indigo-50/50 p-3 text-xs leading-relaxed text-indigo-900">
                  {selectedMatch.explanation}
                </p>

                {/* Weighted Breakdown */}
                <div className="space-y-2.5">
                  <h4 className="text-sm font-semibold text-navy-900">Score Breakdown</h4>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {Object.entries(selectedMatch.scoreBreakdown ?? {}).map(([key, item]) => (
                      <div key={key} className="rounded-lg border border-navy-100 bg-navy-50/40 p-3 text-xs">
                        <div className="flex items-center justify-between font-medium text-navy-800">
                          <span>{BREAKDOWN_LABELS[key] ?? key}</span>
                          <span>{item.applicable ? `${item.score}%` : 'N/A'}</span>
                        </div>
                        {item.applicable && <Progress value={item.score} className="mt-2 h-1.5" />}
                        <p className="mt-1.5 text-[11px] text-navy-500">{item.note}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <Separator />

                {/* Skills Comparison */}
                <div className="space-y-3">
                  <h4 className="text-sm font-semibold text-navy-900">Skill Comparison</h4>
                  {(['MATCHED', 'PARTIAL', 'MISSING'] as const).map((status) => {
                    const list = selectedMatch.skills.filter((s) => s.status === status);
                    if (list.length === 0) return null;
                    return (
                      <div key={status} className="space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-navy-400">
                          {status} ({list.length})
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {list.map((sk) => (
                            <Badge
                              key={sk.id}
                              variant={
                                status === 'MATCHED'
                                  ? 'success'
                                  : status === 'PARTIAL'
                                    ? 'warning'
                                    : 'destructive'
                              }
                            >
                              {sk.jobSkillName} · {sk.matchMethod.replace('_', ' ')}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Strengths & Recommendations */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <Card>
                    <CardHeader className="p-4 pb-2">
                      <CardTitle className="text-sm">Strengths</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-0">
                      {selectedMatch.strengths.length === 0 ? (
                        <p className="text-xs text-navy-500">Add verified skills to surface strengths.</p>
                      ) : (
                        <ul className="list-disc space-y-1 pl-4 text-xs text-navy-700">
                          {selectedMatch.strengths.map((s, i) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ul>
                      )}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="p-4 pb-2">
                      <CardTitle className="text-sm">Recommendations</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-0">
                      {selectedMatch.recommendations.length === 0 ? (
                        <p className="text-xs text-navy-500">No immediate gaps identified.</p>
                      ) : (
                        <ul className="list-disc space-y-1 pl-4 text-xs text-navy-700">
                          {selectedMatch.recommendations.map((r, i) => (
                            <li key={i}>{r}</li>
                          ))}
                        </ul>
                      )}
                    </CardContent>
                  </Card>
                </div>

                <div className="flex flex-wrap gap-3 text-[11px] text-navy-500">
                  <span>Data coverage: {selectedMatch.dataCoveragePercent}%</span>
                  <span>Confidence: {selectedMatch.confidenceLevel}</span>
                  <span>
                    Method: {selectedMatch.usedEmbeddings ? 'Taxonomy + Gemini Embeddings' : 'Deterministic Taxonomy'}
                  </span>
                </div>
              </div>

              <DialogFooter>
                <Button variant="outline" asChild>
                  <Link to={`/dashboard/jobs/${selectedMatch.jobId}/analysis`}>
                    View JD Analysis
                  </Link>
                </Button>
                <Button
                  disabled={generateResumeMutation.isPending}
                  onClick={() => generateResumeMutation.mutate(selectedMatch.jobId)}
                >
                  {generateResumeMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileText className="h-4 w-4" />
                  )}
                  Generate Resume
                </Button>
                {selectedMatch.job.jobUrl && (
                  <Button variant="outline" asChild>
                    <a href={selectedMatch.job.jobUrl} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="h-4 w-4" />
                      Open Posting
                    </a>
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
