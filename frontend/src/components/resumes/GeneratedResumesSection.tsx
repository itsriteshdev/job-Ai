import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Download,
  Edit3,
  FileText,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { jobsApi, resumeGeneratorApi } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/apiClient';
import { formatRelativeDate } from '@/lib/utils';
import type { GeneratedResumeItem, ResumeTemplateKey } from '@/types/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';

export function GeneratedResumesSection() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [openModal, setOpenModal] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState<ResumeTemplateKey>('ats-classic');
  const [deleteTarget, setDeleteTarget] = useState<GeneratedResumeItem | null>(null);

  const generatedQuery = useQuery({
    queryKey: ['generated-resumes'],
    queryFn: () => resumeGeneratorApi.list(),
  });

  const templatesQuery = useQuery({
    queryKey: ['resume-templates'],
    queryFn: resumeGeneratorApi.listTemplates,
    enabled: openModal,
  });

  const jobsQuery = useQuery({
    queryKey: ['jobs', 'for-resume-generator'],
    queryFn: () => jobsApi.list({ limit: 50 }),
    enabled: openModal,
  });

  const generateMutation = useMutation({
    mutationFn: () =>
      resumeGeneratorApi.generate({
        jobId: selectedJobId,
        templateKey: selectedTemplate,
      }),
    onSuccess: (created) => {
      setOpenModal(false);
      void queryClient.invalidateQueries({ queryKey: ['generated-resumes'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard', 'overview'] });
      toast.success('Tailored ATS resume generated! Opening editor…');
      navigate(`/dashboard/resumes/editor/${created.id}`);
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to generate tailored resume')),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => resumeGeneratorApi.remove(id),
    onSuccess: () => {
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['generated-resumes'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard', 'overview'] });
      toast.success('Tailored resume deleted');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const generated = generatedQuery.data ?? [];

  return (
    <Card className="border-indigo-200/80 bg-gradient-to-br from-indigo-50/40 via-white to-white">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-indigo-600" />
            Tailored AI Resumes
            <Badge variant="default">Phase 6</Badge>
          </CardTitle>
          <CardDescription>
            Generate strictly factual, ATS-friendly, job-specific resumes from your verified
            profile and export selectable-text A4 PDFs.
          </CardDescription>
        </div>
        <Button size="sm" onClick={() => setOpenModal(true)}>
          <Plus className="h-4 w-4" />
          Generate for Job
        </Button>
      </CardHeader>

      <CardContent>
        {generatedQuery.isLoading ? (
          <div className="flex items-center justify-center py-8 text-sm text-navy-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading tailored resumes…
          </div>
        ) : generated.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-indigo-200 bg-white/70 px-6 py-10 text-center">
            <FileText className="mb-2.5 h-7 w-7 text-indigo-400" />
            <p className="text-sm font-semibold text-navy-900">No tailored resumes generated yet</p>
            <p className="mt-1 max-w-md text-xs text-navy-500">
              Analyze a job in Find Jobs (Phase 4), then click &ldquo;Generate for Job&rdquo; to
              build an editable, ATS-optimized resume anchored strictly to your verified profile.
            </p>
          </div>
        ) : (
          <div className="grid gap-3">
            {generated.map((res) => {
              const latestExport = res.exports?.[0] ?? null;
              return (
                <div
                  key={res.id}
                  className="flex flex-col gap-3 rounded-xl border border-navy-200/80 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-navy-900">{res.title}</h3>
                      <Badge variant="outline">{res.template.name}</Badge>
                      <Badge variant="secondary">v{res.currentVersion}</Badge>
                      <Badge
                        variant={
                          res.atsReport.keywordCoveragePercent >= 75
                            ? 'success'
                            : res.atsReport.keywordCoveragePercent >= 50
                              ? 'warning'
                              : 'destructive'
                        }
                      >
                        {res.atsReport.keywordCoveragePercent}% Keywords
                      </Badge>
                      {res.validationWarnings.length > 0 && (
                        <Badge variant="warning">
                          {res.validationWarnings.length} Guard Note(s)
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-navy-500">
                      {res.job.title} at {res.job.companyName} · Updated{' '}
                      {formatRelativeDate(res.updatedAt)} · {res.exports.length} PDF export(s)
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" asChild>
                      <Link to={`/dashboard/resumes/editor/${res.id}`}>
                        <Edit3 className="h-3.5 w-3.5" />
                        Open Editor
                      </Link>
                    </Button>
                    {latestExport && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          void resumeGeneratorApi
                            .downloadExportBlob(res.id, latestExport.id, res.title)
                            .catch((err) => toast.error(getApiErrorMessage(err)))
                        }
                      >
                        <Download className="h-3.5 w-3.5" />
                        PDF
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setDeleteTarget(res)}
                      aria-label="Delete tailored resume"
                    >
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      {/* Generate Modal */}
      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-indigo-600" />
              Generate Tailored ATS Resume
            </DialogTitle>
            <DialogDescription>
              Only verified skills, experience, projects, education, and certifications from your
              profile are used. Missing facts are never invented.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="gen-job-select">Select Job</Label>
              {jobsQuery.isLoading ? (
                <p className="text-xs text-navy-500">Loading jobs…</p>
              ) : (jobsQuery.data?.jobs ?? []).length === 0 ? (
                <p className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
                  No jobs found yet. Add and analyze a job in Find Jobs first.
                </p>
              ) : (
                <select
                  id="gen-job-select"
                  value={selectedJobId}
                  onChange={(e) => setSelectedJobId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-navy-200 bg-white px-3 text-sm text-navy-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="">Choose an analyzed job…</option>
                  {(jobsQuery.data?.jobs ?? []).map((job) => (
                    <option key={job.id} value={job.id}>
                      {job.title} — {job.companyName}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Template</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {(templatesQuery.data ?? []).map((tpl) => (
                  <button
                    key={tpl.templateKey}
                    type="button"
                    onClick={() => setSelectedTemplate(tpl.templateKey)}
                    className={`rounded-lg border p-2.5 text-left transition-all ${
                      selectedTemplate === tpl.templateKey
                        ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500/30'
                        : 'border-navy-200 bg-white hover:border-navy-300'
                    }`}
                  >
                    <p className="text-xs font-semibold text-navy-900">{tpl.name}</p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-navy-500">
                      {tpl.description}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenModal(false)}>
              Cancel
            </Button>
            <Button
              disabled={!selectedJobId || generateMutation.isPending}
              onClick={() => generateMutation.mutate()}
            >
              {generateMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Generate Resume
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Modal */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete tailored resume?</DialogTitle>
            <DialogDescription>
              Remove <span className="font-semibold text-navy-900">{deleteTarget?.title}</span> and
              all its saved versions and private PDF exports?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
