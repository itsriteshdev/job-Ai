import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Bell,
  Bookmark,
  Briefcase,
  Building2,
  ExternalLink,
  Link2,
  Loader2,
  MapPin,
  Plus,
  Search,
  Server,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { jobsApi, savedJobsApi } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/apiClient';
import { formatRelativeDate } from '@/lib/utils';
import type { EmploymentType, JobItem, RemoteType } from '@/types/api';
import { SavedJobsTab } from '@/features/jobs/SavedJobsTab';
import { JobAlertsTab } from '@/features/jobs/JobAlertsTab';
import { JobSourcesTab } from '@/features/jobs/JobSourcesTab';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

function formatSalary(job: JobItem): string | null {
  if (job.salaryMin === null && job.salaryMax === null) return null;
  const currency = job.salaryCurrency || 'USD';
  if (job.salaryMin !== null && job.salaryMax !== null) {
    return `${currency} ${job.salaryMin.toLocaleString()} – ${job.salaryMax.toLocaleString()}`;
  }
  const value = job.salaryMin ?? job.salaryMax;
  return `${currency} ${value!.toLocaleString()}`;
}

export function FindJobsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [company, setCompany] = useState('');
  const [department, setDepartment] = useState('');
  const [location, setLocation] = useState('');
  const [remoteType, setRemoteType] = useState<'' | RemoteType>('');
  const [employmentType, setEmploymentType] = useState<'' | EmploymentType>('');
  const [experienceLevel, setExperienceLevel] = useState<'' | 'entry' | 'mid' | 'senior' | 'lead'>('');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'salaryHigh' | 'company'>('newest');
  const [page, setPage] = useState(1);

  const [selectedJob, setSelectedJob] = useState<JobItem | null>(null);
  const [manualDialogOpen, setManualDialogOpen] = useState(false);
  const [urlDialogOpen, setUrlDialogOpen] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [urlNotice, setUrlNotice] = useState<string | null>(null);

  // Manual form state
  const [mTitle, setMTitle] = useState('');
  const [mCompany, setMCompany] = useState('');
  const [mLocation, setMLocation] = useState('');
  const [mRemote, setMRemote] = useState<RemoteType>('UNSPECIFIED');
  const [mEmpType, setMEmpType] = useState<'' | EmploymentType>('');
  const [mSalaryMin, setMSalaryMin] = useState('');
  const [mSalaryMax, setMSalaryMax] = useState('');
  const [mCurrency, setMCurrency] = useState('');
  const [mUrl, setMUrl] = useState('');
  const [mSkills, setMSkills] = useState('');
  const [mDescription, setMDescription] = useState('');
  const [mSourceName, setMSourceName] = useState('manual');

  const jobsQuery = useQuery({
    queryKey: ['jobs', search, company, department, location, remoteType, employmentType, experienceLevel, sortBy, page],
    queryFn: () =>
      jobsApi.list({
        search: search || undefined,
        company: company || undefined,
        department: department || undefined,
        location: location || undefined,
        remoteType: remoteType || undefined,
        employmentType: employmentType || undefined,
        experienceLevel: experienceLevel || undefined,
        sortBy,
        page,
        limit: 12,
      }),
  });

  const invalidateJobs = () => {
    void queryClient.invalidateQueries({ queryKey: ['jobs'] });
    void queryClient.invalidateQueries({ queryKey: ['saved-jobs'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard', 'overview'] });
  };

  const toggleSaveMutation = useMutation({
    mutationFn: async (job: JobItem) => {
      if (job.isSaved) {
        await savedJobsApi.remove(job.id);
      } else {
        await savedJobsApi.save(job.id);
      }
    },
    onSuccess: (_data, job) => {
      invalidateJobs();
      toast.success(job.isSaved ? 'Removed from saved jobs' : 'Job saved');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const createManualMutation = useMutation({
    mutationFn: () =>
      jobsApi.createManual({
        title: mTitle.trim(),
        companyName: mCompany.trim(),
        description: mDescription.trim(),
        location: mLocation.trim() || null,
        remoteType: mRemote,
        employmentType: mEmpType || null,
        salaryMin: mSalaryMin.trim() ? Number(mSalaryMin) : null,
        salaryMax: mSalaryMax.trim() ? Number(mSalaryMax) : null,
        salaryCurrency: mCurrency.trim() || null,
        requiredSkills: mSkills.split(',').map((s) => s.trim()).filter(Boolean),
        jobUrl: mUrl.trim() || null,
        sourceName: mSourceName,
      }),
    onSuccess: () => {
      invalidateJobs();
      setManualDialogOpen(false);
      resetManualForm();
      toast.success('Job added to your workspace');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const submitUrlMutation = useMutation({
    mutationFn: (url: string) => jobsApi.submitUrl(url, true),
    onSuccess: (res) => {
      if (res.saved) {
        invalidateJobs();
        setUrlDialogOpen(false);
        setUrlInput('');
        setUrlNotice(null);
        toast.success('Job metadata verified and saved!');
        return;
      }
      if (res.duplicate) {
        setUrlDialogOpen(false);
        setUrlInput('');
        toast.info('This job already exists in your workspace.');
        return;
      }

      // Clean fallback: pre-fill manual entry dialog with whatever public fields were found
      setUrlDialogOpen(false);
      setMTitle(res.extracted?.title ?? '');
      setMCompany(res.extracted?.companyName ?? '');
      setMDescription(res.extracted?.description ?? '');
      setMLocation(res.extracted?.location ?? '');
      setMRemote(res.extracted?.remoteType ?? 'UNSPECIFIED');
      setMEmpType(res.extracted?.employmentType ?? '');
      setMSalaryMin(res.extracted?.salaryMin ? String(res.extracted.salaryMin) : '');
      setMSalaryMax(res.extracted?.salaryMax ? String(res.extracted.salaryMax) : '');
      setMCurrency(res.extracted?.salaryCurrency ?? '');
      setMUrl(res.canonicalUrl);
      setMSourceName(res.extracted?.sourceName ?? 'user_url');
      setUrlNotice(
        res.reason ?? 'Please review and complete the job details manually before saving.'
      );
      setManualDialogOpen(true);
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const resetManualForm = () => {
    setMTitle('');
    setMCompany('');
    setMLocation('');
    setMRemote('UNSPECIFIED');
    setMEmpType('');
    setMSalaryMin('');
    setMSalaryMax('');
    setMCurrency('');
    setMUrl('');
    setMSkills('');
    setMDescription('');
    setMSourceName('manual');
    setUrlNotice(null);
  };

  const openManualBlank = () => {
    resetManualForm();
    setManualDialogOpen(true);
  };

  const jobs = jobsQuery.data?.jobs ?? [];
  const pagination = jobsQuery.data?.pagination;

  return (
    <div className="space-y-6 animate-fade-in-up">
      <PageHeader
        title="Find Jobs"
        description="Discover, filter, submit, save, and alert on job opportunities from compliant, authorized sources."
        badge={<Badge variant="success">Phase 3 Active</Badge>}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setUrlDialogOpen(true)}>
              <Link2 className="h-4 w-4" />
              Submit URL
            </Button>
            <Button size="sm" onClick={openManualBlank}>
              <Plus className="h-4 w-4" />
              Add Job
            </Button>
          </div>
        }
      />

      <Tabs defaultValue="discover" className="w-full">
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 sm:w-auto">
          <TabsTrigger value="discover">
            <Search className="h-4 w-4" />
            Discover
          </TabsTrigger>
          <TabsTrigger value="saved">
            <Bookmark className="h-4 w-4" />
            Saved Jobs
          </TabsTrigger>
          <TabsTrigger value="alerts">
            <Bell className="h-4 w-4" />
            Job Alerts
          </TabsTrigger>
          <TabsTrigger value="sources">
            <Server className="h-4 w-4" />
            Sources
          </TabsTrigger>
        </TabsList>

        <TabsContent value="discover" className="space-y-5">
          {/* Search & Filter Bar */}
          <Card>
            <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
              <div className="relative lg:col-span-2">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
                <Input
                  placeholder="Search title, company, skills…"
                  className="pl-9"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              <Input
                placeholder="Location…"
                value={location}
                onChange={(e) => {
                  setLocation(e.target.value);
                  setPage(1);
                }}
              />

              <Input
                placeholder="Company…"
                value={company}
                onChange={(e) => {
                  setCompany(e.target.value);
                  setPage(1);
                }}
              />

              <Input
                placeholder="Department…"
                value={department}
                onChange={(e) => {
                  setDepartment(e.target.value);
                  setPage(1);
                }}
              />

              <select
                value={remoteType}
                onChange={(e) => {
                  setRemoteType(e.target.value as '' | RemoteType);
                  setPage(1);
                }}
                className="flex h-10 w-full rounded-lg border border-navy-200 bg-white px-3 text-xs text-navy-800"
              >
                <option value="">All Work Modes</option>
                <option value="REMOTE">Remote</option>
                <option value="HYBRID">Hybrid</option>
                <option value="ONSITE">On-site</option>
              </select>

              <select
                value={employmentType}
                onChange={(e) => {
                  setEmploymentType(e.target.value as '' | EmploymentType);
                  setPage(1);
                }}
                className="flex h-10 w-full rounded-lg border border-navy-200 bg-white px-3 text-xs text-navy-800"
              >
                <option value="">All Job Types</option>
                <option value="FULL_TIME">Full-time</option>
                <option value="PART_TIME">Part-time</option>
                <option value="INTERNSHIP">Internship</option>
                <option value="FREELANCE">Freelance</option>
                <option value="CONTRACT">Contract</option>
              </select>

              <select
                value={experienceLevel}
                onChange={(e) => {
                  setExperienceLevel(e.target.value as '' | 'entry' | 'mid' | 'senior' | 'lead');
                  setPage(1);
                }}
                className="flex h-10 w-full rounded-lg border border-navy-200 bg-white px-3 text-xs text-navy-800"
              >
                <option value="">Any Experience</option>
                <option value="entry">Entry (0–2y)</option>
                <option value="mid">Mid (2–5y)</option>
                <option value="senior">Senior (5–9y)</option>
                <option value="lead">Lead (8+y)</option>
              </select>
            </CardContent>
          </Card>

          {/* Results Count & Sort */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-navy-500">
            <span>
              {pagination ? `${pagination.total} job${pagination.total === 1 ? '' : 's'} found` : ''}
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="h-8 rounded-lg border border-navy-200 bg-white px-2.5 text-xs text-navy-800"
            >
              <option value="newest">Sort: Newest</option>
              <option value="oldest">Sort: Oldest</option>
              <option value="salaryHigh">Sort: Highest Salary</option>
              <option value="company">Sort: Company A–Z</option>
            </select>
          </div>

          {/* Job List */}
          {jobsQuery.isLoading ? (
            <Card>
              <CardContent className="flex items-center justify-center py-12 text-sm text-navy-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading jobs…
              </CardContent>
            </Card>
          ) : jobs.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-16 text-center">
                <Briefcase className="mb-3 h-8 w-8 text-navy-300" />
                <p className="text-sm font-semibold text-navy-900">No jobs discovered yet</p>
                <p className="mt-1 max-w-md text-xs text-navy-500">
                  Add a job manually, submit a permitted public job URL, or configure an authorized
                  API source in the Sources tab. No fake or scraped jobs are seeded.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                  <Button variant="outline" size="sm" onClick={() => setUrlDialogOpen(true)}>
                    <Link2 className="h-4 w-4" />
                    Submit Job URL
                  </Button>
                  <Button size="sm" onClick={openManualBlank}>
                    <Plus className="h-4 w-4" />
                    Add Job Manually
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                {jobs.map((job) => {
                  const salary = formatSalary(job);
                  return (
                    <Card
                      key={job.id}
                      className="flex flex-col transition-shadow hover:shadow-soft"
                    >
                      <CardContent className="flex flex-1 flex-col gap-3 p-5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <button
                              type="button"
                              onClick={() => setSelectedJob(job)}
                              className="text-left text-base font-semibold text-navy-900 hover:text-indigo-600"
                            >
                              {job.title}
                            </button>
                            <p className="inline-flex items-center gap-1.5 text-sm font-medium text-navy-700">
                              <Building2 className="h-3.5 w-3.5 text-navy-400" />
                              {job.companyName}
                            </p>
                          </div>
                          <Button
                            variant={job.isSaved ? 'subtle' : 'outline'}
                            size="icon"
                            onClick={() => toggleSaveMutation.mutate(job)}
                            aria-label={job.isSaved ? 'Unsave job' : 'Save job'}
                          >
                            <Bookmark
                              className={`h-4 w-4 ${job.isSaved ? 'fill-indigo-600 text-indigo-600' : ''}`}
                            />
                          </Button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-navy-500">
                          {job.externalMetadata?.provider === 'GREENHOUSE' && (
                            <Badge variant="success" className="text-[11px]">
                              Greenhouse
                            </Badge>
                          )}
                          {job.externalMetadata?.department && (
                            <Badge variant="outline" className="text-[11px]">
                              {job.externalMetadata.department}
                            </Badge>
                          )}
                          {job.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" />
                              {job.location}
                            </span>
                          )}
                          {job.remoteType !== 'UNSPECIFIED' && (
                            <Badge variant="default" className="text-[11px]">
                              {job.remoteType}
                            </Badge>
                          )}
                          {job.employmentType && (
                            <Badge variant="secondary" className="text-[11px]">
                              {job.employmentType.replace('_', ' ')}
                            </Badge>
                          )}
                          {salary && (
                            <Badge variant="success" className="text-[11px]">
                              {salary}
                            </Badge>
                          )}
                        </div>

                        <p className="line-clamp-2 text-xs leading-relaxed text-navy-600">
                          {job.description}
                        </p>

                        {job.requiredSkills.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {job.requiredSkills.slice(0, 5).map((skill) => (
                              <Badge key={skill} variant="outline" className="text-[11px]">
                                {skill}
                              </Badge>
                            ))}
                          </div>
                        )}

                        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-navy-100 pt-3 text-[11px] text-navy-400">
                          <span>
                            {job.postedAt
                              ? `Posted ${formatRelativeDate(job.postedAt)}`
                              : `Added ${formatRelativeDate(job.createdAt)}`}
                          </span>
                          <div className="flex items-center gap-3">
                            {(job.externalMetadata?.applicationUrl || job.jobUrl) && (
                              <a
                                href={job.externalMetadata?.applicationUrl || job.jobUrl || '#'}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                              >
                                <ExternalLink className="h-3 w-3" />
                                Apply Now
                              </a>
                            )}
                            <Link
                              to={`/dashboard/jobs/${job.id}/analysis`}
                              className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
                            >
                              <Sparkles className="h-3 w-3" />
                              Analyze
                            </Link>
                            <button
                              type="button"
                              onClick={() => setSelectedJob(job)}
                              className="font-semibold text-navy-700 hover:underline"
                            >
                              Details
                            </button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              {pagination && pagination.totalPages > 1 && (
                <div className="flex items-center justify-center gap-3 pt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Previous
                  </Button>
                  <span className="text-xs text-navy-600">
                    Page {pagination.page} of {pagination.totalPages}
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
            </>
          )}
        </TabsContent>

        <TabsContent value="saved">
          <SavedJobsTab />
        </TabsContent>

        <TabsContent value="alerts">
          <JobAlertsTab />
        </TabsContent>

        <TabsContent value="sources">
          <JobSourcesTab />
        </TabsContent>
      </Tabs>

      {/* Submit Job URL Dialog */}
      <Dialog open={urlDialogOpen} onOpenChange={setUrlDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit a Job URL</DialogTitle>
            <DialogDescription>
              JobPilot AI inspects only permitted public JobPosting metadata. If a platform blocks
              automated access (e.g., LinkedIn, Naukri), you&apos;ll be taken straight to the manual
              entry form.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!urlInput.trim()) return;
              submitUrlMutation.mutate(urlInput.trim());
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="submit-url-input">Job Posting URL</Label>
              <Input
                id="submit-url-input"
                type="url"
                placeholder="https://company.com/careers/software-engineer"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setUrlDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitUrlMutation.isPending}>
                {submitUrlMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Inspect URL
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Manual Job Entry Dialog */}
      <Dialog open={manualDialogOpen} onOpenChange={setManualDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Add Job Manually</DialogTitle>
            <DialogDescription>
              Enter accurate details from the posting. Leave optional fields blank if undisclosed.
            </DialogDescription>
          </DialogHeader>

          {urlNotice && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>{urlNotice}</span>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!mTitle.trim() || !mCompany.trim() || mDescription.trim().length < 10) {
                toast.error('Title, company name, and description (10+ chars) are required.');
                return;
              }
              createManualMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="m-title">Job title</Label>
                <Input id="m-title" value={mTitle} onChange={(e) => setMTitle(e.target.value)} placeholder="Full-Stack Engineer" required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="m-company">Company name</Label>
                <Input id="m-company" value={mCompany} onChange={(e) => setMCompany(e.target.value)} placeholder="Acme Inc." required />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="m-loc">Location (optional)</Label>
                <Input id="m-loc" value={mLocation} onChange={(e) => setMLocation(e.target.value)} placeholder="Remote / NYC" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="m-remote">Work mode</Label>
                <select
                  id="m-remote"
                  value={mRemote}
                  onChange={(e) => setMRemote(e.target.value as RemoteType)}
                  className="flex h-10 w-full rounded-lg border border-navy-200 bg-white px-3 text-xs"
                >
                  <option value="UNSPECIFIED">Unspecified</option>
                  <option value="REMOTE">Remote</option>
                  <option value="HYBRID">Hybrid</option>
                  <option value="ONSITE">On-site</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="m-type">Employment type</Label>
                <select
                  id="m-type"
                  value={mEmpType}
                  onChange={(e) => setMEmpType(e.target.value as '' | EmploymentType)}
                  className="flex h-10 w-full rounded-lg border border-navy-200 bg-white px-3 text-xs"
                >
                  <option value="">Unspecified</option>
                  <option value="FULL_TIME">Full-time</option>
                  <option value="PART_TIME">Part-time</option>
                  <option value="INTERNSHIP">Internship</option>
                  <option value="FREELANCE">Freelance</option>
                  <option value="CONTRACT">Contract</option>
                </select>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="m-smin">Salary min (optional)</Label>
                <Input id="m-smin" type="number" value={mSalaryMin} onChange={(e) => setMSalaryMin(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="m-smax">Salary max (optional)</Label>
                <Input id="m-smax" type="number" value={mSalaryMax} onChange={(e) => setMSalaryMax(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="m-curr">Currency</Label>
                <Input id="m-curr" placeholder="USD / INR" value={mCurrency} onChange={(e) => setMCurrency(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="m-url">Job URL (optional)</Label>
              <Input id="m-url" type="url" value={mUrl} onChange={(e) => setMUrl(e.target.value)} placeholder="https://..." />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="m-skills">Required skills (comma-separated, optional)</Label>
              <Input id="m-skills" value={mSkills} onChange={(e) => setMSkills(e.target.value)} placeholder="TypeScript, React, PostgreSQL" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="m-desc">Job description</Label>
              <Textarea id="m-desc" rows={5} value={mDescription} onChange={(e) => setMDescription(e.target.value)} placeholder="Paste the job description…" required />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setManualDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createManualMutation.isPending}>
                {createManualMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Job
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Job Details Modal */}
      <Dialog open={Boolean(selectedJob)} onOpenChange={(o) => !o && setSelectedJob(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {selectedJob && (
            <>
              <DialogHeader>
                <DialogTitle>{selectedJob.title}</DialogTitle>
                <DialogDescription>
                  {selectedJob.companyName}
                  {selectedJob.location ? ` · ${selectedJob.location}` : ''}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline">Source: {selectedJob.sourceName}</Badge>
                  {selectedJob.remoteType !== 'UNSPECIFIED' && (
                    <Badge variant="default">{selectedJob.remoteType}</Badge>
                  )}
                  {selectedJob.employmentType && (
                    <Badge variant="secondary">{selectedJob.employmentType.replace('_', ' ')}</Badge>
                  )}
                  {formatSalary(selectedJob) && (
                    <Badge variant="success">{formatSalary(selectedJob)}</Badge>
                  )}
                </div>

                {selectedJob.requiredSkills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedJob.requiredSkills.map((sk) => (
                      <Badge key={sk} variant="outline">
                        {sk}
                      </Badge>
                    ))}
                  </div>
                )}

                <div className="whitespace-pre-wrap rounded-xl border border-navy-100 bg-navy-50/40 p-4 text-xs leading-relaxed text-navy-700">
                  {selectedJob.description}
                </div>
              </div>
              <DialogFooter>
                <Button variant="subtle" asChild>
                  <Link to={`/dashboard/jobs/${selectedJob.id}/analysis`}>
                    <Sparkles className="h-4 w-4" />
                    Analyze with AI
                  </Link>
                </Button>
                <Button
                  variant="outline"
                  onClick={() => toggleSaveMutation.mutate(selectedJob)}
                >
                  <Bookmark className={`h-4 w-4 ${selectedJob.isSaved ? 'fill-indigo-600 text-indigo-600' : ''}`} />
                  {selectedJob.isSaved ? 'Saved' : 'Save Job'}
                </Button>
                {selectedJob.jobUrl && (
                  <Button asChild>
                    <a href={selectedJob.jobUrl} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="h-4 w-4" />
                      View Original Posting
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
