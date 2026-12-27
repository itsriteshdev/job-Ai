import { useCallback, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Sparkles,
  Star,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { toast } from 'sonner';
import { resumesApi } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/apiClient';
import { formatRelativeDate } from '@/lib/utils';
import type {
  ExtractedResumeDraft,
  ResumeExtractionStatus,
  ResumeItem,
  SkillCategory,
} from '@/types/api';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { GeneratedResumesSection } from '@/components/resumes/GeneratedResumesSection';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const STATUS_BADGE: Record<
  ResumeExtractionStatus,
  { label: string; variant: 'secondary' | 'default' | 'success' | 'warning' | 'destructive' }
> = {
  PENDING: { label: 'Ready to Extract', variant: 'secondary' },
  PROCESSING: { label: 'Extracting…', variant: 'default' },
  COMPLETED: { label: 'Review Draft', variant: 'warning' },
  OCR_REQUIRED: { label: 'OCR Required', variant: 'destructive' },
  FAILED: { label: 'Extraction Failed', variant: 'destructive' },
  CONFIRMED: { label: 'Verified & Saved', variant: 'success' },
};

const VALID_SKILL_CATS = new Set<SkillCategory>([
  'TECHNICAL',
  'PROGRAMMING_LANGUAGE',
  'FRAMEWORK',
  'DATABASE',
  'TOOL',
  'SOFT_SKILL',
]);

interface ReviewState {
  resumeId: string;
  resumeTitle: string;
  personalInfo: {
    fullName: string;
    phone: string;
    location: string;
    linkedinUrl: string;
    githubUrl: string;
    portfolioUrl: string;
    headline: string;
  };
  professionalSummary: string;
  skills: Array<{ name: string; category: SkillCategory; include: boolean }>;
  education: Array<{
    institution: string;
    degree: string;
    specialization: string;
    startYear: string;
    endYear: string;
    grade: string;
    include: boolean;
  }>;
  experience: Array<{
    company: string;
    jobTitle: string;
    startDate: string;
    endDate: string;
    responsibilities: string;
    include: boolean;
  }>;
  projects: Array<{
    name: string;
    description: string;
    technologies: string;
    githubUrl: string;
    include: boolean;
  }>;
  certifications: Array<{
    name: string;
    issuingOrganization: string;
    issueDate: string;
    include: boolean;
  }>;
}

function buildReviewState(
  resumeId: string,
  resumeTitle: string,
  draft: ExtractedResumeDraft
): ReviewState {
  return {
    resumeId,
    resumeTitle,
    personalInfo: {
      fullName: draft.personalInfo?.fullName ?? '',
      phone: draft.personalInfo?.phone ?? '',
      location: draft.personalInfo?.location ?? '',
      linkedinUrl: draft.personalInfo?.linkedin ?? '',
      githubUrl: draft.personalInfo?.github ?? '',
      portfolioUrl: draft.personalInfo?.portfolio ?? '',
      headline: '',
    },
    professionalSummary: draft.professionalSummary ?? '',
    skills: (draft.skills ?? []).map((s) => {
      const cat = (s.category ?? '').toUpperCase() as SkillCategory;
      return {
        name: s.name,
        category: VALID_SKILL_CATS.has(cat) ? cat : 'TECHNICAL',
        include: true,
      };
    }),
    education: (draft.education ?? []).map((e) => ({
      institution: e.institution,
      degree: e.degree || 'Degree',
      specialization: e.specialization ?? '',
      startYear: e.startYear ?? '',
      endYear: e.endYear ?? '',
      grade: e.grade ?? '',
      include: true,
    })),
    experience: (draft.experience ?? []).map((exp) => ({
      company: exp.company,
      jobTitle: exp.role || 'Role',
      startDate: exp.startDate ?? '',
      endDate: exp.endDate ?? '',
      responsibilities: (exp.responsibilities ?? []).join('\n'),
      include: true,
    })),
    projects: (draft.projects ?? []).map((p) => ({
      name: p.name,
      description: p.description || p.name,
      technologies: (p.technologies ?? []).join(', '),
      githubUrl: p.githubUrl ?? '',
      include: true,
    })),
    certifications: (draft.certifications ?? []).map((c) =>
      typeof c === 'string'
        ? { name: c, issuingOrganization: '', issueDate: '', include: true }
        : {
            name: c.name,
            issuingOrganization: c.issuingOrganization ?? '',
            issueDate: c.issueDate ?? '',
            include: true,
          }
    ),
  };
}

export function ResumesPage() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [customTitle, setCustomTitle] = useState('');
  const [extractingId, setExtractingId] = useState<string | null>(null);
  const [reviewState, setReviewState] = useState<ReviewState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ResumeItem | null>(null);

  const { data: resumes = [], isLoading } = useQuery({
    queryKey: ['resumes'],
    queryFn: resumesApi.list,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['resumes'] });
    void queryClient.invalidateQueries({ queryKey: ['profile'] });
    void queryClient.invalidateQueries({ queryKey: ['education'] });
    void queryClient.invalidateQueries({ queryKey: ['skills'] });
    void queryClient.invalidateQueries({ queryKey: ['experience'] });
    void queryClient.invalidateQueries({ queryKey: ['projects'] });
    void queryClient.invalidateQueries({ queryKey: ['certifications'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard', 'overview'] });
  };

  const uploadMutation = useMutation({
    mutationFn: (file: File) =>
      resumesApi.upload(file, customTitle, (p) => setUploadProgress(p)),
    onSuccess: () => {
      setUploadProgress(null);
      setCustomTitle('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      invalidate();
      toast.success('Resume uploaded securely to private storage');
    },
    onError: (err) => {
      setUploadProgress(null);
      toast.error(getApiErrorMessage(err, 'Failed to upload resume'));
    },
  });

  const handleFile = useCallback(
    (file: File | undefined) => {
      if (!file) return;
      const lower = file.name.toLowerCase();
      if (!lower.endsWith('.pdf') && !lower.endsWith('.docx')) {
        toast.error('Only PDF and DOCX resume files are supported.');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error('File exceeds the 5 MB maximum upload limit.');
        return;
      }
      setUploadProgress(0);
      uploadMutation.mutate(file);
    },
    [uploadMutation]
  );

  const setPrimaryMutation = useMutation({
    mutationFn: (id: string) => resumesApi.setPrimary(id),
    onSuccess: () => {
      invalidate();
      toast.success('Primary resume updated');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => resumesApi.remove(id),
    onSuccess: () => {
      invalidate();
      setDeleteTarget(null);
      toast.success('Resume deleted');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const openReview = async (resume: ResumeItem) => {
    try {
      const data = await resumesApi.getExtraction(resume.id);
      if (!data.extraction.extractedData) {
        toast.error('No extracted draft available yet. Run AI extraction first.');
        return;
      }
      setReviewState(buildReviewState(resume.id, resume.title, data.extraction.extractedData));
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const runExtraction = async (resume: ResumeItem) => {
    setExtractingId(resume.id);
    try {
      await resumesApi.extract(resume.id);
      invalidate();
      toast.success('Resume extracted! Please review and confirm the draft.');
      await openReview(resume);
    } catch (err) {
      invalidate();
      toast.error(getApiErrorMessage(err, 'Extraction failed'));
    } finally {
      setExtractingId(null);
    }
  };

  const confirmMutation = useMutation({
    mutationFn: (state: ReviewState) =>
      resumesApi.confirmExtraction(state.resumeId, {
        personalInfo: {
          fullName: state.personalInfo.fullName || null,
          phone: state.personalInfo.phone || null,
          location: state.personalInfo.location || null,
          linkedinUrl: state.personalInfo.linkedinUrl || null,
          githubUrl: state.personalInfo.githubUrl || null,
          portfolioUrl: state.personalInfo.portfolioUrl || null,
          headline: state.personalInfo.headline || null,
        },
        professionalSummary: state.professionalSummary || null,
        skills: state.skills.map((s) => ({
          name: s.name,
          category: s.category,
          include: s.include,
        })),
        education: state.education.map((e) => ({
          institution: e.institution,
          degree: e.degree || 'Degree',
          specialization: e.specialization || null,
          startYear: e.startYear ? Number(e.startYear) : null,
          endYear: e.endYear ? Number(e.endYear) : null,
          grade: e.grade || null,
          include: e.include,
        })),
        experience: state.experience.map((exp) => ({
          company: exp.company,
          jobTitle: exp.jobTitle,
          startDate: exp.startDate || null,
          endDate: exp.endDate || null,
          responsibilities: exp.responsibilities
            .split('\n')
            .map((r) => r.trim())
            .filter(Boolean),
          include: exp.include,
        })),
        projects: state.projects.map((p) => ({
          name: p.name,
          description: p.description,
          technologies: p.technologies
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          githubUrl: p.githubUrl || null,
          include: p.include,
        })),
        certifications: state.certifications.map((c) => ({
          name: c.name,
          issuingOrganization: c.issuingOrganization || 'Issuer',
          issueDate: c.issueDate || null,
          include: c.include,
        })),
      }),
    onSuccess: (res) => {
      setReviewState(null);
      invalidate();
      toast.success(res.message);
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  return (
    <div className="space-y-6 animate-fade-in-up">
      <PageHeader
        title="My Resumes"
        description="Generate tailored ATS-friendly resumes for analyzed jobs, edit content live, export A4 PDFs, or upload existing PDF/DOCX resumes for AI profile extraction."
        badge={<Badge variant="success">Phase 6 Active</Badge>}
      />

      {/* Phase 6: Tailored AI Resume Generator */}
      <GeneratedResumesSection />

      {/* Drag & Drop Upload Card */}
      <Card>
        <CardHeader>
          <CardTitle>Upload Resume</CardTitle>
          <CardDescription>
            Supports PDF and DOCX files up to 5 MB. Files are stored privately and never exposed as public URLs.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="max-w-sm space-y-1.5">
            <Label htmlFor="resume-title">Label (optional)</Label>
            <Input
              id="resume-title"
              placeholder="e.g., Full-Stack Engineer 2026"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
            />
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleFile(e.dataTransfer.files?.[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
            }}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-all ${
              dragging
                ? 'border-indigo-500 bg-indigo-50/70'
                : 'border-navy-200 bg-navy-50/40 hover:border-indigo-300 hover:bg-indigo-50/30'
            }`}
          >
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <UploadCloud className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-navy-900">
              Drag &amp; drop your resume here, or click to browse
            </p>
            <p className="mt-1 text-xs text-navy-500">PDF or DOCX · Max 5 MB</p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
          </div>

          {uploadProgress !== null && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-navy-600">
                <span>Uploading securely…</span>
                <span>{uploadProgress}%</span>
              </div>
              <Progress value={uploadProgress} />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Resume List */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-navy-900">
          Uploaded Resumes ({resumes.length})
        </h2>

        {isLoading ? (
          <Card>
            <CardContent className="flex items-center justify-center py-10 text-sm text-navy-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading resumes…
            </CardContent>
          </Card>
        ) : resumes.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-14 text-center">
              <FileText className="mb-3 h-8 w-8 text-navy-300" />
              <p className="text-sm font-semibold text-navy-900">No resumes uploaded yet</p>
              <p className="mt-1 max-w-sm text-xs text-navy-500">
                Upload your current PDF or DOCX resume above to extract and verify your profile data.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4">
            {resumes.map((resume) => {
              const status = resume.extraction?.status ?? 'PENDING';
              const badgeMeta = STATUS_BADGE[status];
              const isExtracting = extractingId === resume.id;

              return (
                <Card key={resume.id}>
                  <CardContent className="space-y-3 p-5">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="flex items-start gap-3.5">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                          <FileText className="h-5 w-5" />
                        </div>
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-navy-900">{resume.title}</h3>
                            {resume.isPrimary && (
                              <Badge variant="default">
                                <Star className="h-3 w-3 fill-current" />
                                Primary
                              </Badge>
                            )}
                            <Badge variant={badgeMeta.variant}>{badgeMeta.label}</Badge>
                          </div>
                          <p className="text-xs text-navy-500">
                            {resume.originalFileName} · {resume.fileType} ·{' '}
                            {formatBytes(resume.fileSizeBytes)} · Uploaded{' '}
                            {formatRelativeDate(resume.createdAt)}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          onClick={() => void runExtraction(resume)}
                          disabled={isExtracting}
                        >
                          {isExtracting ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          {status === 'COMPLETED' || status === 'CONFIRMED'
                            ? 'Re-extract'
                            : 'Extract with AI'}
                        </Button>

                        {(status === 'COMPLETED' || status === 'CONFIRMED') && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => void openReview(resume)}
                          >
                            Review Draft
                          </Button>
                        )}

                        {!resume.isPrimary && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setPrimaryMutation.mutate(resume.id)}
                          >
                            Set Primary
                          </Button>
                        )}

                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            void resumesApi
                              .downloadBlob(resume.id, resume.originalFileName)
                              .catch((err) => toast.error(getApiErrorMessage(err)))
                          }
                          aria-label="Download resume"
                        >
                          <Download className="h-4 w-4 text-navy-500" />
                        </Button>

                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeleteTarget(resume)}
                          aria-label="Delete resume"
                        >
                          <Trash2 className="h-4 w-4 text-red-500" />
                        </Button>
                      </div>
                    </div>

                    {status === 'OCR_REQUIRED' && resume.extraction?.errorMessage && (
                      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                        <span>{resume.extraction.errorMessage}</span>
                      </div>
                    )}

                    {status === 'FAILED' && resume.extraction?.errorMessage && (
                      <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{resume.extraction.errorMessage}</span>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* AI Extraction Review & Approval Modal */}
      <Dialog open={Boolean(reviewState)} onOpenChange={(o) => !o && setReviewState(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-indigo-600" />
              Review AI-Extracted Resume Data
            </DialogTitle>
            <DialogDescription>
              Nothing is saved to your verified profile until you confirm below. Uncheck items you
              do not want imported and fill in any highlighted missing fields.
            </DialogDescription>
          </DialogHeader>

          {reviewState && (
            <div className="space-y-6 py-2">
              {/* Personal Info */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-navy-900">Personal Information</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      ['fullName', 'Full name'],
                      ['headline', 'Headline (optional)'],
                      ['phone', 'Phone'],
                      ['location', 'Location'],
                      ['linkedinUrl', 'LinkedIn URL'],
                      ['githubUrl', 'GitHub URL'],
                      ['portfolioUrl', 'Portfolio URL'],
                    ] as const
                  ).map(([key, label]) => {
                    const value = reviewState.personalInfo[key];
                    const missing = !value;
                    return (
                      <div key={key} className="space-y-1">
                        <Label className="flex items-center gap-1.5 text-xs">
                          <span>{label}</span>
                          {missing && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                              Missing
                            </span>
                          )}
                        </Label>
                        <Input
                          value={value}
                          className={missing ? 'border-amber-300 bg-amber-50/30' : ''}
                          onChange={(e) =>
                            setReviewState((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    personalInfo: { ...prev.personalInfo, [key]: e.target.value },
                                  }
                                : prev
                            )
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Summary */}
              <div className="space-y-1.5">
                <Label className="text-sm font-semibold text-navy-900">Professional Summary</Label>
                <Textarea
                  rows={3}
                  value={reviewState.professionalSummary}
                  className={!reviewState.professionalSummary ? 'border-amber-300 bg-amber-50/30' : ''}
                  onChange={(e) =>
                    setReviewState((prev) =>
                      prev ? { ...prev, professionalSummary: e.target.value } : prev
                    )
                  }
                />
              </div>

              <Separator />

              {/* Skills */}
              <div className="space-y-2.5">
                <h3 className="text-sm font-semibold text-navy-900">
                  Skills ({reviewState.skills.filter((s) => s.include).length} selected)
                </h3>
                {reviewState.skills.length === 0 ? (
                  <p className="text-xs text-navy-500">No skills detected in this resume.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {reviewState.skills.map((skill, idx) => (
                      <label
                        key={`${skill.name}-${idx}`}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                          skill.include
                            ? 'border-indigo-200 bg-indigo-50/60 text-indigo-900'
                            : 'border-navy-200 bg-navy-50 text-navy-400'
                        }`}
                      >
                        <Checkbox
                          checked={skill.include}
                          onCheckedChange={(checked) =>
                            setReviewState((prev) => {
                              if (!prev) return prev;
                              const next = [...prev.skills];
                              next[idx] = { ...next[idx], include: checked === true };
                              return { ...prev, skills: next };
                            })
                          }
                        />
                        <span>{skill.name}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {/* Education */}
              {reviewState.education.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-sm font-semibold text-navy-900">Education</h3>
                  <div className="space-y-2">
                    {reviewState.education.map((edu, idx) => (
                      <div key={idx} className="flex items-start gap-2.5 rounded-lg border border-navy-200 p-3 text-xs">
                        <Checkbox
                          checked={edu.include}
                          onCheckedChange={(c) =>
                            setReviewState((prev) => {
                              if (!prev) return prev;
                              const next = [...prev.education];
                              next[idx] = { ...next[idx], include: c === true };
                              return { ...prev, education: next };
                            })
                          }
                        />
                        <div className="space-y-0.5">
                          <p className="font-semibold text-navy-900">
                            {edu.degree} {edu.specialization ? `· ${edu.specialization}` : ''}
                          </p>
                          <p className="text-navy-600">{edu.institution}</p>
                          <p className="text-navy-400">
                            {edu.startYear || '?'} – {edu.endYear || '?'}
                            {edu.grade ? ` · Grade: ${edu.grade}` : ''}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Experience */}
              {reviewState.experience.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-sm font-semibold text-navy-900">Experience</h3>
                  <div className="space-y-2">
                    {reviewState.experience.map((exp, idx) => (
                      <div key={idx} className="flex items-start gap-2.5 rounded-lg border border-navy-200 p-3 text-xs">
                        <Checkbox
                          checked={exp.include}
                          onCheckedChange={(c) =>
                            setReviewState((prev) => {
                              if (!prev) return prev;
                              const next = [...prev.experience];
                              next[idx] = { ...next[idx], include: c === true };
                              return { ...prev, experience: next };
                            })
                          }
                        />
                        <div className="space-y-0.5">
                          <p className="font-semibold text-navy-900">{exp.jobTitle}</p>
                          <p className="text-navy-600">
                            {exp.company} · {exp.startDate || '?'} – {exp.endDate || 'Present'}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Projects */}
              {reviewState.projects.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-sm font-semibold text-navy-900">Projects</h3>
                  <div className="space-y-2">
                    {reviewState.projects.map((proj, idx) => (
                      <div key={idx} className="flex items-start gap-2.5 rounded-lg border border-navy-200 p-3 text-xs">
                        <Checkbox
                          checked={proj.include}
                          onCheckedChange={(c) =>
                            setReviewState((prev) => {
                              if (!prev) return prev;
                              const next = [...prev.projects];
                              next[idx] = { ...next[idx], include: c === true };
                              return { ...prev, projects: next };
                            })
                          }
                        />
                        <div className="space-y-0.5">
                          <p className="font-semibold text-navy-900">{proj.name}</p>
                          <p className="text-navy-600">{proj.description}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Certifications */}
              {reviewState.certifications.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-sm font-semibold text-navy-900">Certifications</h3>
                  <div className="space-y-2">
                    {reviewState.certifications.map((cert, idx) => (
                      <div key={idx} className="flex items-center gap-2.5 rounded-lg border border-navy-200 p-3 text-xs">
                        <Checkbox
                          checked={cert.include}
                          onCheckedChange={(c) =>
                            setReviewState((prev) => {
                              if (!prev) return prev;
                              const next = [...prev.certifications];
                              next[idx] = { ...next[idx], include: c === true };
                              return { ...prev, certifications: next };
                            })
                          }
                        />
                        <span className="font-medium text-navy-900">{cert.name}</span>
                        {cert.issuingOrganization && (
                          <span className="text-navy-500">· {cert.issuingOrganization}</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setReviewState(null)}>
              Cancel
            </Button>
            <Button
              disabled={confirmMutation.isPending || !reviewState}
              onClick={() => reviewState && confirmMutation.mutate(reviewState)}
            >
              {confirmMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Confirm &amp; Save to Profile
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete resume?</DialogTitle>
            <DialogDescription>
              Permanently remove <span className="font-semibold text-navy-900">{deleteTarget?.title}</span>{' '}
              and its stored file from private storage?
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
    </div>
  );
}
