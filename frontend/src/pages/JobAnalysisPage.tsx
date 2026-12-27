import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  GraduationCap,
  History,
  Info,
  Loader2,
  MapPin,
  Quote,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { jobAnalysisApi, jobMatchingApi, resumeGeneratorApi } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/apiClient';
import { formatRelativeDate } from '@/lib/utils';
import type { JobSkillCategory, JobSkillRequirementItem } from '@/types/api';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';

const SKILL_CATEGORY_LABELS: Record<Exclude<JobSkillCategory, 'SOFT_SKILL'>, string> = {
  PROGRAMMING_LANGUAGE: 'Programming Languages',
  FRAMEWORK: 'Frameworks',
  LIBRARY: 'Libraries',
  DATABASE: 'Databases',
  CLOUD: 'Cloud Platforms',
  DEVELOPER_TOOL: 'Developer Tools',
  TESTING_TOOL: 'Testing Tools',
  TECHNOLOGY: 'Technologies',
  OTHER_TECHNICAL: 'Other Technical Skills',
};

export function JobAnalysisPage() {
  const { jobId = '' } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [selectedEvidence, setSelectedEvidence] = useState<{
    label: string;
    evidence: string;
  } | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const analysisQuery = useQuery({
    queryKey: ['job-analysis', jobId],
    queryFn: () => jobAnalysisApi.getLatest(jobId),
    enabled: Boolean(jobId),
    refetchInterval: (query) => {
      const status = query.state.data?.analysis?.status;
      return status === 'PENDING' || status === 'PROCESSING' ? 3000 : false;
    },
  });

  const historyQuery = useQuery({
    queryKey: ['job-analysis', jobId, 'history'],
    queryFn: () => jobAnalysisApi.getHistory(jobId),
    enabled: Boolean(jobId) && showHistory,
  });

  const runMutation = useMutation({
    mutationFn: (force: boolean) =>
      force ? jobAnalysisApi.reanalyze(jobId, true) : jobAnalysisApi.analyze(jobId, true),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['job-analysis', jobId] });
      void queryClient.invalidateQueries({ queryKey: ['job-analysis', jobId, 'history'] });
      toast.success(
        res.cached
          ? 'Reused cached analysis (job description unchanged)'
          : 'Job description analyzed successfully'
      );
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Job analysis failed')),
  });

  const matchMutation = useMutation({
    mutationFn: () => jobMatchingApi.matchJob(jobId),
    onSuccess: (match) => {
      void queryClient.invalidateQueries({ queryKey: ['matches'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard', 'overview'] });
      toast.success(`Match calculated: ${match.overallScore}% compatibility`);
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Matching failed')),
  });

  const generateResumeMutation = useMutation({
    mutationFn: () => resumeGeneratorApi.generate({ jobId, templateKey: 'ats-classic' }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['generated-resumes'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard', 'overview'] });
      toast.success('Tailored ATS resume generated!');
      navigate(`/dashboard/resumes/editor/${res.id}`);
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Resume generation failed')),
  });

  const analysis = analysisQuery.data?.analysis ?? null;
  const job = analysisQuery.data?.job;
  const isStale = analysisQuery.data?.stale ?? false;

  const groupedTechSkills = useMemo(() => {
    const groups = new Map<Exclude<JobSkillCategory, 'SOFT_SKILL'>, JobSkillRequirementItem[]>();
    for (const skill of analysis?.skills ?? []) {
      if (skill.category === 'SOFT_SKILL') continue;
      const list = groups.get(skill.category) ?? [];
      list.push(skill);
      groups.set(skill.category, list);
    }
    return Array.from(groups.entries());
  }, [analysis]);

  const softSkills = useMemo(
    () => (analysis?.skills ?? []).filter((s) => s.category === 'SOFT_SKILL'),
    [analysis]
  );

  const educationReqs = useMemo(
    () => (analysis?.requirements ?? []).filter((r) => r.requirementType === 'EDUCATION'),
    [analysis]
  );

  const certReqs = useMemo(
    () => (analysis?.requirements ?? []).filter((r) => r.requirementType === 'CERTIFICATION'),
    [analysis]
  );

  const benefitReqs = useMemo(
    () => (analysis?.requirements ?? []).filter((r) => r.requirementType === 'BENEFIT'),
    [analysis]
  );

  if (analysisQuery.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-16 w-96 max-w-full" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-36 rounded-xl lg:col-span-2" />
          <Skeleton className="h-36 rounded-xl" />
        </div>
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  if (analysisQuery.isError || !job) {
    return (
      <Card className="border-red-200 bg-red-50/40">
        <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
          <AlertTriangle className="h-8 w-8 text-red-500" />
          <p className="text-sm font-semibold text-navy-900">Unable to load job analysis</p>
          <p className="text-xs text-navy-600">{getApiErrorMessage(analysisQuery.error)}</p>
          <Button variant="outline" size="sm" asChild>
            <Link to="/dashboard/jobs">Back to Find Jobs</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const salaryText =
    analysis && (analysis.salaryMin !== null || analysis.salaryMax !== null)
      ? `${analysis.salaryCurrency || 'USD'} ${
          analysis.salaryMin !== null ? analysis.salaryMin.toLocaleString() : ''
        }${
          analysis.salaryMin !== null && analysis.salaryMax !== null ? ' – ' : ''
        }${analysis.salaryMax !== null ? analysis.salaryMax.toLocaleString() : ''}`
      : null;

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="flex items-center gap-2 text-xs text-navy-500">
        <Link
          to="/dashboard/jobs"
          className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Find Jobs
        </Link>
      </div>

      <PageHeader
        title={job.title}
        description={`${job.companyName}${job.location ? ` · ${job.location}` : ''}`}
        badge={
          <div className="flex flex-wrap gap-2">
            {analysis ? (
              <Badge
                variant={
                  analysis.status === 'COMPLETED'
                    ? 'success'
                    : analysis.status === 'FAILED'
                      ? 'destructive'
                      : 'default'
                }
              >
                {analysis.status}
              </Badge>
            ) : (
              <Badge variant="secondary">Not Analyzed</Badge>
            )}
            {isStale && <Badge variant="warning">Description Changed</Badge>}
          </div>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {analysis && (
              <>
                <Button
                  variant="subtle"
                  size="sm"
                  disabled={matchMutation.isPending}
                  onClick={() => matchMutation.mutate()}
                >
                  {matchMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  Match My Profile
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={generateResumeMutation.isPending}
                  onClick={() => generateResumeMutation.mutate()}
                >
                  {generateResumeMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileText className="h-4 w-4" />
                  )}
                  Generate Resume
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowHistory((v) => !v)}
                >
                  <History className="h-4 w-4" />
                  History
                </Button>
              </>
            )}
            {job.jobUrl && (
              <Button variant="outline" size="sm" asChild>
                <a href={job.jobUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4" />
                  Posting
                </a>
              </Button>
            )}
            <Button
              size="sm"
              disabled={runMutation.isPending}
              onClick={() => runMutation.mutate(Boolean(analysis))}
            >
              {runMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : analysis ? (
                <RefreshCw className="h-4 w-4" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {analysis ? 'Reanalyze' : 'Analyze with AI'}
            </Button>
          </div>
        }
      />

      {!analysis ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <Sparkles className="h-7 w-7" />
            </div>
            <h2 className="text-lg font-semibold text-navy-900">Ready to analyze this role</h2>
            <p className="mt-2 max-w-md text-sm text-navy-500">
              Use Google Gemini to extract structured mandatory vs. preferred skills, soft skills,
              education, experience requirements, responsibilities, and evidence snippets from this
              job description.
            </p>
            <Button
              className="mt-6"
              disabled={runMutation.isPending}
              onClick={() => runMutation.mutate(false)}
            >
              {runMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Analyze with AI
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Metadata strip */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-indigo-200/70 bg-indigo-50/50 px-4 py-3 text-xs text-indigo-900">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Info className="h-4 w-4 text-indigo-600" />
              AI-structured report (source facts preserved)
            </span>
            {analysis.analyzedAt && (
              <span className="inline-flex items-center gap-1 text-indigo-800/80">
                <Clock className="h-3.5 w-3.5" />
                Analyzed {formatRelativeDate(analysis.analyzedAt)}
              </span>
            )}
            <span className="text-indigo-800/80">Model: {analysis.modelName}</span>
            {analysis.totalTokens !== null && (
              <span className="text-indigo-800/80">Tokens: {analysis.totalTokens}</span>
            )}
          </div>

          {isStale && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <span>
                The job description has changed since the last analysis. Click Reanalyze to refresh
                requirements.
              </span>
              <Button size="sm" variant="outline" onClick={() => runMutation.mutate(true)}>
                Reanalyze now
              </Button>
            </div>
          )}

          {/* Overview + Key Facts */}
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Job Overview</CardTitle>
                <CardDescription>AI-generated concise summary based solely on the posting.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm leading-relaxed text-navy-700">
                  {analysis.summary || 'Summary not provided.'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {analysis.jobCategory && <Badge variant="default">{analysis.jobCategory}</Badge>}
                  {analysis.department && <Badge variant="secondary">{analysis.department}</Badge>}
                  {analysis.employmentType && (
                    <Badge variant="outline">{analysis.employmentType.replace('_', ' ')}</Badge>
                  )}
                  {analysis.remoteType && analysis.remoteType !== 'UNSPECIFIED' && (
                    <Badge variant="outline">{analysis.remoteType}</Badge>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Key Facts</CardTitle>
                <CardDescription>Explicitly stated values only.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-navy-500">
                    <Building2 className="h-3.5 w-3.5" />
                    Company
                  </span>
                  <span className="font-medium text-navy-900">{job.companyName}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-navy-500">
                    <MapPin className="h-3.5 w-3.5" />
                    Location
                  </span>
                  <span className="font-medium text-navy-900">
                    {job.location || 'Not provided'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-navy-500">
                    <Briefcase className="h-3.5 w-3.5" />
                    Experience
                  </span>
                  <span className="font-medium text-navy-900">
                    {analysis.experienceMin !== null || analysis.experienceMax !== null
                      ? `${analysis.experienceMin ?? 0}${
                          analysis.experienceMax !== null ? `–${analysis.experienceMax}` : '+'
                        } yrs`
                      : 'Not specified'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-navy-500">Fresher Eligible</span>
                  <span className="font-medium text-navy-900">
                    {analysis.fresherEligible === true
                      ? 'Yes (explicit)'
                      : analysis.fresherEligible === false
                        ? 'No'
                        : 'Not specified'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-navy-500">Salary Range</span>
                  <span className="font-medium text-navy-900">{salaryText || 'Not provided'}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-navy-500">Deadline</span>
                  <span className="font-medium text-navy-900">
                    {analysis.applicationDeadline
                      ? new Date(analysis.applicationDeadline).toLocaleDateString()
                      : 'Not provided'}
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Evidence preview bar */}
          {selectedEvidence && (
            <div className="flex items-start justify-between gap-3 rounded-xl border border-indigo-200 bg-white p-4 shadow-xs">
              <div className="flex items-start gap-2.5 text-xs">
                <Quote className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                <div>
                  <p className="font-semibold text-navy-900">
                    Evidence for: {selectedEvidence.label}
                  </p>
                  <p className="mt-1 italic text-navy-600">&ldquo;{selectedEvidence.evidence}&rdquo;</p>
                </div>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setSelectedEvidence(null)}>
                Dismiss
              </Button>
            </div>
          )}

          {/* Technical Skills */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Technical Skills</CardTitle>
                  <CardDescription>
                    Grouped by category. Click any skill with a quote icon to inspect evidence from the posting.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <Badge variant="default">Mandatory</Badge>
                  <Badge variant="outline">Preferred</Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              {groupedTechSkills.length === 0 ? (
                <p className="text-xs text-navy-500">No explicit technical skills extracted.</p>
              ) : (
                groupedTechSkills.map(([cat, list]) => (
                  <div key={cat} className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-navy-400">
                      {SKILL_CATEGORY_LABELS[cat]}
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {list.map((skill) => {
                        const isMandatory = skill.requirementType === 'MANDATORY';
                        return (
                          <button
                            key={skill.id}
                            type="button"
                            onClick={() =>
                              skill.evidence &&
                              setSelectedEvidence({
                                label: `${skill.skillName} (${skill.requirementType})`,
                                evidence: skill.evidence,
                              })
                            }
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                              isMandatory
                                ? 'border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                                : 'border-navy-200 bg-white text-navy-700 hover:bg-navy-50'
                            } ${skill.evidence ? 'cursor-pointer' : 'cursor-default'}`}
                          >
                            <span>{skill.skillName}</span>
                            <span className="text-[10px] opacity-70">{skill.importance}</span>
                            {skill.evidence && <Quote className="h-3 w-3 opacity-60" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Soft Skills & Education */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Soft Skills</CardTitle>
                <CardDescription>Explicitly mentioned interpersonal and working traits.</CardDescription>
              </CardHeader>
              <CardContent>
                {softSkills.length === 0 ? (
                  <p className="text-xs text-navy-500">No soft skills explicitly mentioned.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {softSkills.map((s) => (
                      <Badge key={s.id} variant="secondary">
                        {s.skillName}
                      </Badge>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <GraduationCap className="h-4.5 w-4.5 text-indigo-600" />
                  Education &amp; Certifications
                </CardTitle>
                <CardDescription>Explicit academic eligibility only.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {educationReqs.length === 0 && certReqs.length === 0 ? (
                  <p className="text-navy-500">No education or certification requirements stated.</p>
                ) : (
                  <>
                    {educationReqs.map((r) => (
                      <div key={r.id} className="flex items-start justify-between gap-2 rounded-lg border border-navy-100 bg-navy-50/50 p-2.5">
                        <span className="text-navy-800">{r.description}</span>
                        <Badge variant={r.isMandatory ? 'default' : 'outline'}>
                          {r.isMandatory ? 'Required' : 'Preferred'}
                        </Badge>
                      </div>
                    ))}
                    {certReqs.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {certReqs.map((c) => (
                          <Badge key={c.id} variant="outline">
                            {c.description}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Qualifications Side-by-Side */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Mandatory Qualifications</CardTitle>
              </CardHeader>
              <CardContent>
                {analysis.qualifications.length === 0 ? (
                  <p className="text-xs text-navy-500">Not explicitly separated in posting.</p>
                ) : (
                  <ul className="space-y-2 text-xs text-navy-700">
                    {analysis.qualifications.map((item, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Preferred Qualifications</CardTitle>
              </CardHeader>
              <CardContent>
                {analysis.preferredQualifications.length === 0 ? (
                  <p className="text-xs text-navy-500">No preferred qualifications listed.</p>
                ) : (
                  <ul className="list-disc space-y-1.5 pl-4 text-xs text-navy-700">
                    {analysis.preferredQualifications.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Responsibilities & Additional Info */}
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Key Responsibilities</CardTitle>
              </CardHeader>
              <CardContent>
                {analysis.responsibilities.length === 0 ? (
                  <p className="text-xs text-navy-500">No responsibilities extracted.</p>
                ) : (
                  <ul className="list-disc space-y-1.5 pl-5 text-sm text-navy-700">
                    {analysis.responsibilities.map((r, idx) => (
                      <li key={idx}>{r}</li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Additional Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {benefitReqs.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="font-semibold text-navy-800">Benefits</p>
                    <div className="flex flex-wrap gap-1.5">
                      {benefitReqs.map((b) => (
                        <Badge key={b.id} variant="success">
                          {b.description}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
                {benefitReqs.length > 0 && analysis.additionalRequirements.length > 0 && (
                  <Separator />
                )}
                {analysis.additionalRequirements.length > 0 ? (
                  <ul className="list-disc space-y-1 pl-4 text-navy-600">
                    {analysis.additionalRequirements.map((a, idx) => (
                      <li key={idx}>{a}</li>
                    ))}
                  </ul>
                ) : (
                  benefitReqs.length === 0 && (
                    <p className="text-navy-500">No additional details specified.</p>
                  )
                )}
              </CardContent>
            </Card>
          </div>

          {/* Analysis History */}
          {showHistory && (
            <Card>
              <CardHeader>
                <CardTitle>Analysis History</CardTitle>
                <CardDescription>Audit log of previous runs for this job.</CardDescription>
              </CardHeader>
              <CardContent>
                {(historyQuery.data?.history ?? []).length === 0 ? (
                  <p className="text-xs text-navy-500">No history entries yet.</p>
                ) : (
                  <div className="divide-y divide-navy-100 text-xs">
                    {(historyQuery.data?.history ?? []).map((entry) => (
                      <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                        <div className="flex items-center gap-2">
                          <Badge variant={entry.status === 'COMPLETED' ? 'success' : entry.status === 'FAILED' ? 'destructive' : 'secondary'}>
                            {entry.status}
                          </Badge>
                          <span className="font-mono text-[11px] text-navy-400">
                            hash:{entry.descriptionHash.slice(0, 10)}
                          </span>
                        </div>
                        <span className="text-navy-500">{formatRelativeDate(entry.createdAt)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
