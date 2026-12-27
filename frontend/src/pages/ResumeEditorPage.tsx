import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Download,
  FileDown,
  History,
  Info,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { toast } from 'sonner';
import { resumeGeneratorApi } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/apiClient';
import { formatRelativeDate } from '@/lib/utils';
import type {
  ResumeContent,
  ResumeSectionKey,
  ResumeTemplateKey,
} from '@/types/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';

type EditorTab = 'personal' | ResumeSectionKey;

const SECTION_LABELS: Record<EditorTab, string> = {
  personal: 'Personal Details',
  summary: 'Summary',
  skills: 'Technical Skills',
  experience: 'Experience',
  projects: 'Projects',
  education: 'Education',
  certifications: 'Certifications',
  optional: 'Optional Sections',
};

const TEMPLATE_STYLES: Record<
  ResumeTemplateKey,
  { wrapper: string; header: string; name: string; headline: string; h2: string; label: string }
> = {
  'ats-classic': {
    wrapper: 'font-serif text-black bg-white',
    header: 'border-b border-black pb-2.5 mb-3',
    name: 'text-2xl font-bold tracking-tight text-black',
    headline: 'text-sm text-neutral-800',
    h2: 'text-[11px] font-bold uppercase tracking-wider text-black border-b border-black pb-0.5 mb-2',
    label: 'ATS Classic',
  },
  'modern-professional': {
    wrapper: 'font-sans text-slate-900 bg-white',
    header: 'border-l-4 border-indigo-700 pl-3 mb-4',
    name: 'text-2xl font-bold tracking-tight text-slate-900',
    headline: 'text-sm font-semibold text-indigo-700',
    h2: 'text-[11px] font-bold uppercase tracking-wider text-indigo-950 border-b border-indigo-200 pb-1 mb-2',
    label: 'Modern Professional',
  },
  minimal: {
    wrapper: 'font-sans text-neutral-900 bg-white',
    header: 'text-center border-b border-neutral-900 pb-2.5 mb-3',
    name: 'text-xl font-bold tracking-tight',
    headline: 'text-xs text-neutral-600',
    h2: 'text-[10px] font-bold uppercase tracking-widest text-neutral-900 border-b border-neutral-300 pb-0.5 mb-2',
    label: 'Minimal',
  },
  developer: {
    wrapper: 'font-sans text-slate-900 bg-white',
    header: 'border-b-2 border-slate-900 pb-2.5 mb-3',
    name: 'text-2xl font-bold font-mono tracking-tight',
    headline: 'text-xs text-slate-600',
    h2: 'text-[11px] font-bold font-mono uppercase tracking-wider text-slate-900 border-b border-slate-400 pb-0.5 mb-2',
    label: 'Developer Resume',
  },
};

function joinLines(arr: string[]): string {
  return arr.join('\n');
}

function splitLines(text: string): string[] {
  return text
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

function splitCsv(text: string): string[] {
  return text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function ResumeEditorPage() {
  const { id = '' } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<EditorTab>('summary');
  const [title, setTitle] = useState('');
  const [templateKey, setTemplateKey] = useState<ResumeTemplateKey>('ats-classic');
  const [draft, setDraft] = useState<ResumeContent | null>(null);
  const [dirty, setDirty] = useState(false);
  const [zoom, setZoom] = useState(90);
  const [showHistory, setShowHistory] = useState(false);

  const resumeQuery = useQuery({
    queryKey: ['generated-resume', id],
    queryFn: () => resumeGeneratorApi.getById(id),
    enabled: Boolean(id),
  });

  const templatesQuery = useQuery({
    queryKey: ['resume-templates'],
    queryFn: resumeGeneratorApi.listTemplates,
  });

  const historyQuery = useQuery({
    queryKey: ['generated-resume-history', id],
    queryFn: () => resumeGeneratorApi.getHistory(id),
    enabled: Boolean(id) && showHistory,
  });

  useEffect(() => {
    if (resumeQuery.data && !draft) {
      setTitle(resumeQuery.data.title);
      setTemplateKey(resumeQuery.data.template.templateKey);
      setDraft(resumeQuery.data.content);
      setDirty(false);
    }
  }, [resumeQuery.data, draft]);

  const updateDraft = (updater: (prev: ResumeContent) => ResumeContent) => {
    setDraft((prev) => (prev ? updater(prev) : prev));
    setDirty(true);
  };

  const saveMutation = useMutation({
    mutationFn: () =>
      resumeGeneratorApi.update(id, {
        title: title.trim() || resumeQuery.data?.title,
        templateKey,
        content: draft ?? undefined,
        note: 'Saved from interactive Resume Editor',
      }),
    onSuccess: (updated) => {
      setDraft(updated.content);
      setTitle(updated.title);
      setTemplateKey(updated.template.templateKey);
      setDirty(false);
      queryClient.setQueryData(['generated-resume', id], updated);
      void queryClient.invalidateQueries({ queryKey: ['generated-resumes'] });
      void queryClient.invalidateQueries({ queryKey: ['generated-resume-history', id] });
      toast.success(`Saved version v${updated.currentVersion} and refreshed ATS report`);
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to save resume')),
  });

  const exportMutation = useMutation({
    mutationFn: async () => {
      if (dirty && draft) {
        await resumeGeneratorApi.update(id, {
          title: title.trim() || resumeQuery.data?.title,
          templateKey,
          content: draft,
          note: 'Auto-saved before PDF export',
        });
        setDirty(false);
      }
      return resumeGeneratorApi.exportPdf(id);
    },
    onSuccess: async (exp) => {
      void queryClient.invalidateQueries({ queryKey: ['generated-resume', id] });
      void queryClient.invalidateQueries({ queryKey: ['generated-resumes'] });
      toast.success('PDF generated and saved to private storage');
      try {
        await resumeGeneratorApi.downloadExportBlob(id, exp.id, title || 'JobPilot_Resume');
      } catch {
        toast.info('PDF saved. Click Download PDF to retry browser download.');
      }
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'PDF export failed')),
  });

  const moveSection = (key: ResumeSectionKey, dir: -1 | 1) => {
    updateDraft((prev) => {
      const order = [...prev.sectionOrder];
      const idx = order.indexOf(key);
      const nextIdx = idx + dir;
      if (idx === -1 || nextIdx < 0 || nextIdx >= order.length) return prev;
      [order[idx], order[nextIdx]] = [order[nextIdx], order[idx]];
      return { ...prev, sectionOrder: order };
    });
  };

  if (resumeQuery.isLoading || !draft) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-navy-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-600" />
        Loading AI Resume Editor…
      </div>
    );
  }

  if (resumeQuery.isError || !resumeQuery.data) {
    return (
      <Card className="border-red-200 bg-red-50/40">
        <CardContent className="space-y-3 py-12 text-center">
          <AlertTriangle className="mx-auto h-8 w-8 text-red-500" />
          <p className="text-sm font-semibold text-navy-900">Unable to load generated resume</p>
          <p className="text-xs text-navy-600">{getApiErrorMessage(resumeQuery.error)}</p>
          <Button variant="outline" size="sm" asChild>
            <Link to="/dashboard/resumes">Back to My Resumes</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const record = resumeQuery.data;
  const ats = record.atsReport;
  const tplStyle = TEMPLATE_STYLES[templateKey] ?? TEMPLATE_STYLES['ats-classic'];
  const latestExport = record.exports?.[0] ?? null;

  const previewOrder: ResumeSectionKey[] =
    templateKey === 'developer' &&
    draft.sectionOrder[0] === 'summary' &&
    draft.sectionOrder[1] === 'skills' &&
    draft.sectionOrder[2] === 'experience' &&
    draft.sectionOrder[3] === 'projects'
      ? ['summary', 'skills', 'projects', 'experience', 'education', 'certifications', 'optional']
      : draft.sectionOrder;

  const renderPreviewSection = (key: ResumeSectionKey) => {
    switch (key) {
      case 'summary':
        if (!draft.professionalSummary.trim()) return null;
        return (
          <div key={key} className="mb-3">
            <h2 className={tplStyle.h2}>Professional Summary</h2>
            <p className="text-[11px] leading-relaxed">{draft.professionalSummary}</p>
          </div>
        );

      case 'skills': {
        const rows: Array<[string, string[]]> = [
          ['Programming Languages', draft.skills.programmingLanguages],
          ['Frameworks', draft.skills.frameworks],
          ['Databases', draft.skills.databases],
          ['Cloud Technologies', draft.skills.cloudTechnologies],
          ['Developer Tools', draft.skills.developerTools],
          ['Other Technical Skills', draft.skills.otherTechnicalSkills],
          ['Soft Skills', draft.skills.softSkills],
        ].filter(([, arr]) => (arr as string[]).length > 0) as Array<[string, string[]]>;
        if (rows.length === 0) return null;
        return (
          <div key={key} className="mb-3">
            <h2 className={tplStyle.h2}>Technical Skills</h2>
            <div className="space-y-0.5 text-[10.5px] leading-snug">
              {rows.map(([label, items]) => (
                <div key={label}>
                  <span className="font-bold">{label}: </span>
                  <span>{items.join(', ')}</span>
                </div>
              ))}
            </div>
          </div>
        );
      }

      case 'experience':
        if (draft.experience.length === 0) return null;
        return (
          <div key={key} className="mb-3">
            <h2 className={tplStyle.h2}>Experience</h2>
            <div className="space-y-2.5">
              {draft.experience.map((exp, idx) => (
                <div key={`${exp.company}-${idx}`}>
                  <div className="flex items-baseline justify-between gap-2 text-[11px]">
                    <div>
                      <span className="font-bold">{exp.jobTitle}</span>
                      <span className="text-neutral-700"> — {exp.company}</span>
                    </div>
                    <span className="shrink-0 text-[10px] text-neutral-600">
                      {exp.startDate} – {exp.isCurrent || !exp.endDate ? 'Present' : exp.endDate}
                    </span>
                  </div>
                  {exp.location && (
                    <p className="text-[9.5px] text-neutral-500">
                      {exp.location} · {exp.employmentType.replace('_', ' ')}
                    </p>
                  )}
                  {(exp.responsibilities.length > 0 || exp.achievements.length > 0) && (
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[10.5px] leading-snug">
                      {[...exp.responsibilities, ...exp.achievements].map((b, bi) => (
                        <li key={bi}>{b}</li>
                      ))}
                    </ul>
                  )}
                  {exp.technologies.length > 0 && (
                    <p className="mt-0.5 text-[9.5px] text-neutral-600">
                      <strong>Tech:</strong> {exp.technologies.join(', ')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        );

      case 'projects':
        if (draft.projects.length === 0) return null;
        return (
          <div key={key} className="mb-3">
            <h2 className={tplStyle.h2}>Projects</h2>
            <div className="space-y-2">
              {draft.projects.map((p, idx) => (
                <div key={`${p.name}-${idx}`}>
                  <div className="flex items-baseline justify-between gap-2 text-[11px]">
                    <div>
                      <span className="font-bold">{p.name}</span>
                      {p.role && <span className="text-neutral-600"> · {p.role}</span>}
                    </div>
                    <span className="text-[9.5px] text-indigo-700">
                      {[p.githubUrl && 'GitHub', p.liveUrl && 'Live'].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                  {p.description && <p className="mt-0.5 text-[10.5px]">{p.description}</p>}
                  {p.achievements.length > 0 && (
                    <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-[10.5px]">
                      {p.achievements.map((a, ai) => (
                        <li key={ai}>{a}</li>
                      ))}
                    </ul>
                  )}
                  {p.technologies.length > 0 && (
                    <p className="mt-0.5 text-[9.5px] text-neutral-600">
                      <strong>Stack:</strong> {p.technologies.join(', ')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        );

      case 'education':
        if (draft.education.length === 0) return null;
        return (
          <div key={key} className="mb-3">
            <h2 className={tplStyle.h2}>Education</h2>
            <div className="space-y-1.5">
              {draft.education.map((edu, idx) => (
                <div key={`${edu.institution}-${idx}`} className="text-[10.5px]">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <span className="font-bold">
                        {edu.degree}
                        {edu.specialization ? ` in ${edu.specialization}` : ''}
                      </span>
                      <span className="text-neutral-700"> — {edu.institution}</span>
                    </div>
                    <span className="shrink-0 text-[10px] text-neutral-600">
                      {edu.startYear} – {edu.isCurrent || !edu.endYear ? 'Present' : edu.endYear}
                    </span>
                  </div>
                  {edu.grade && <p className="text-[9.5px] text-neutral-600">Grade: {edu.grade}</p>}
                </div>
              ))}
            </div>
          </div>
        );

      case 'certifications':
        if (draft.certifications.length === 0) return null;
        return (
          <div key={key} className="mb-3">
            <h2 className={tplStyle.h2}>Certifications</h2>
            <div className="space-y-1 text-[10.5px]">
              {draft.certifications.map((c, idx) => (
                <div key={`${c.name}-${idx}`} className="flex items-baseline justify-between gap-2">
                  <span>
                    <span className="font-bold">{c.name}</span> — {c.issuingOrganization}
                  </span>
                  <span className="shrink-0 text-[10px] text-neutral-600">{c.issueDate}</span>
                </div>
              ))}
            </div>
          </div>
        );

      case 'optional': {
        const nonEmpty = draft.optionalSections.filter((s) => s.heading.trim() && s.items.length > 0);
        if (nonEmpty.length === 0) return null;
        return (
          <div key={key} className="space-y-3">
            {nonEmpty.map((sec) => (
              <div key={sec.id}>
                <h2 className={tplStyle.h2}>{sec.heading}</h2>
                <ul className="list-disc space-y-0.5 pl-4 text-[10.5px]">
                  {sec.items.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        );
      }
    }
  };

  return (
    <div className="space-y-4 animate-fade-in-up">
      {/* Top Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-navy-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/dashboard/resumes">
              <ArrowLeft className="h-4 w-4" />
              Resumes
            </Link>
          </Button>
          <Input
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setDirty(true);
            }}
            className="h-9 w-72 max-w-full font-semibold"
            aria-label="Resume title"
          />
          <Badge variant="outline">v{record.currentVersion}</Badge>
          {dirty && <Badge variant="warning">Unsaved changes</Badge>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setShowHistory(true)}>
            <History className="h-3.5 w-3.5" />
            History
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
          >
            {saveMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            Save Draft
          </Button>
          <Button
            size="sm"
            onClick={() => exportMutation.mutate()}
            disabled={exportMutation.isPending}
          >
            {exportMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileDown className="h-3.5 w-3.5" />
            )}
            Export PDF
          </Button>
          {latestExport && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                void resumeGeneratorApi
                  .downloadExportBlob(id, latestExport.id, title || 'JobPilot_Resume')
                  .catch((err) => toast.error(getApiErrorMessage(err)))
              }
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </Button>
          )}
        </div>
      </div>

      {/* Anti-hallucination validator warnings banner */}
      {record.validationWarnings.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Factuality Guard Applied ({record.validationWarnings.length} note(s))
          </div>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-amber-800">
            {record.validationWarnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* 3-Panel Editor Grid */}
      <div className="grid gap-4 xl:grid-cols-[330px_minmax(0,1fr)_310px]">
        {/* LEFT PANEL: Section Navigation & Editor */}
        <Card className="flex flex-col">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Sections &amp; Content</CardTitle>
            <div className="flex flex-wrap gap-1.5 pt-2">
              <button
                type="button"
                onClick={() => setActiveTab('personal')}
                className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                  activeTab === 'personal'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-navy-100 text-navy-700 hover:bg-navy-200'
                }`}
              >
                Personal
              </button>
              {draft.sectionOrder.map((sec, idx) => (
                <div key={sec} className="inline-flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab(sec)}
                    className={`rounded-l-md px-2 py-1 text-[11px] font-medium transition-colors ${
                      activeTab === sec
                        ? 'bg-indigo-600 text-white'
                        : 'bg-navy-100 text-navy-700 hover:bg-navy-200'
                    }`}
                  >
                    {SECTION_LABELS[sec].split(' ')[0]}
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${sec} up`}
                    disabled={idx === 0}
                    onClick={() => moveSection(sec, -1)}
                    className="rounded-none bg-navy-100 px-1 py-1 text-navy-500 hover:bg-navy-200 disabled:opacity-30"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${sec} down`}
                    disabled={idx === draft.sectionOrder.length - 1}
                    onClick={() => moveSection(sec, 1)}
                    className="rounded-r-md bg-navy-100 px-1 py-1 text-navy-500 hover:bg-navy-200 disabled:opacity-30"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </CardHeader>

          <Separator />

          <CardContent className="max-h-[68vh] space-y-4 overflow-y-auto pt-4 text-xs">
            {activeTab === 'personal' && (
              <div className="space-y-3">
                {(
                  [
                    ['fullName', 'Full name'],
                    ['headline', 'Headline'],
                    ['email', 'Email'],
                    ['phone', 'Phone'],
                    ['location', 'Location'],
                    ['linkedinUrl', 'LinkedIn URL'],
                    ['githubUrl', 'GitHub URL'],
                    ['portfolioUrl', 'Portfolio URL'],
                  ] as const
                ).map(([field, label]) => (
                  <div key={field} className="space-y-1">
                    <Label className="text-[11px]">{label}</Label>
                    <Input
                      className="h-8 text-xs"
                      value={draft.personalInfo[field] ?? ''}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          personalInfo: {
                            ...prev.personalInfo,
                            [field]: e.target.value || (field === 'fullName' || field === 'email' ? '' : null),
                          },
                        }))
                      }
                    />
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'summary' && (
              <div className="space-y-1.5">
                <Label className="text-[11px]">Tailored Professional Summary</Label>
                <Textarea
                  rows={7}
                  className="text-xs"
                  value={draft.professionalSummary}
                  onChange={(e) =>
                    updateDraft((prev) => ({ ...prev, professionalSummary: e.target.value }))
                  }
                />
                <p className="text-[11px] text-navy-400">
                  Keep it concise (2–3 sentences) and strictly factual.
                </p>
              </div>
            )}

            {activeTab === 'skills' && (
              <div className="space-y-3">
                {(
                  [
                    ['programmingLanguages', 'Programming Languages'],
                    ['frameworks', 'Frameworks & Libraries'],
                    ['databases', 'Databases'],
                    ['cloudTechnologies', 'Cloud Technologies'],
                    ['developerTools', 'Developer Tools'],
                    ['otherTechnicalSkills', 'Other Technical Skills'],
                    ['softSkills', 'Soft Skills'],
                  ] as const
                ).map(([bucket, label]) => (
                  <div key={bucket} className="space-y-1">
                    <Label className="text-[11px]">{label} (comma-separated)</Label>
                    <Textarea
                      rows={2}
                      className="text-xs"
                      value={draft.skills[bucket].join(', ')}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          skills: {
                            ...prev.skills,
                            [bucket]: splitCsv(e.target.value),
                          },
                        }))
                      }
                    />
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'experience' && (
              <div className="space-y-4">
                {draft.experience.length === 0 ? (
                  <p className="text-navy-500">No verified experience entries found.</p>
                ) : (
                  draft.experience.map((exp, idx) => (
                    <div key={idx} className="space-y-2 rounded-lg border border-navy-200 p-3">
                      <p className="font-semibold text-navy-900">
                        {exp.jobTitle} · {exp.company}
                      </p>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Responsibilities (one per line)</Label>
                        <Textarea
                          rows={3}
                          className="text-xs"
                          value={joinLines(exp.responsibilities)}
                          onChange={(e) =>
                            updateDraft((prev) => {
                              const next = [...prev.experience];
                              next[idx] = { ...next[idx], responsibilities: splitLines(e.target.value) };
                              return { ...prev, experience: next };
                            })
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Achievements (one per line)</Label>
                        <Textarea
                          rows={2}
                          className="text-xs"
                          value={joinLines(exp.achievements)}
                          onChange={(e) =>
                            updateDraft((prev) => {
                              const next = [...prev.experience];
                              next[idx] = { ...next[idx], achievements: splitLines(e.target.value) };
                              return { ...prev, experience: next };
                            })
                          }
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'projects' && (
              <div className="space-y-4">
                {draft.projects.length === 0 ? (
                  <p className="text-navy-500">No verified projects found.</p>
                ) : (
                  draft.projects.map((proj, idx) => (
                    <div key={idx} className="space-y-2 rounded-lg border border-navy-200 p-3">
                      <p className="font-semibold text-navy-900">{proj.name}</p>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Description</Label>
                        <Textarea
                          rows={3}
                          className="text-xs"
                          value={proj.description}
                          onChange={(e) =>
                            updateDraft((prev) => {
                              const next = [...prev.projects];
                              next[idx] = { ...next[idx], description: e.target.value };
                              return { ...prev, projects: next };
                            })
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Key Achievements (one per line)</Label>
                        <Textarea
                          rows={2}
                          className="text-xs"
                          value={joinLines(proj.achievements)}
                          onChange={(e) =>
                            updateDraft((prev) => {
                              const next = [...prev.projects];
                              next[idx] = { ...next[idx], achievements: splitLines(e.target.value) };
                              return { ...prev, projects: next };
                            })
                          }
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'education' && (
              <div className="space-y-3">
                {draft.education.length === 0 ? (
                  <p className="text-navy-500">No verified education entries found.</p>
                ) : (
                  draft.education.map((edu, idx) => (
                    <div key={idx} className="rounded-lg border border-navy-200 p-3">
                      <p className="font-semibold text-navy-900">{edu.degree}</p>
                      <p className="text-navy-600">{edu.institution}</p>
                      <p className="text-[11px] text-navy-400">
                        {edu.startYear} – {edu.isCurrent || !edu.endYear ? 'Present' : edu.endYear}
                        {edu.grade ? ` · Grade: ${edu.grade}` : ''}
                      </p>
                      <p className="mt-1 text-[10px] text-navy-400">
                        Academic facts are locked to your verified profile to prevent accidental edits.
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'certifications' && (
              <div className="space-y-2.5">
                {draft.certifications.length === 0 ? (
                  <p className="text-navy-500">No verified certifications found.</p>
                ) : (
                  draft.certifications.map((c, idx) => (
                    <div key={idx} className="rounded-lg border border-navy-200 p-3">
                      <p className="font-semibold text-navy-900">{c.name}</p>
                      <p className="text-navy-600">
                        {c.issuingOrganization} · {c.issueDate}
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'optional' && (
              <div className="space-y-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() =>
                    updateDraft((prev) => ({
                      ...prev,
                      optionalSections: [
                        ...prev.optionalSections,
                        {
                          id: crypto.randomUUID(),
                          heading: 'Achievements',
                          items: [],
                        },
                      ],
                    }))
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Optional Section
                </Button>

                {draft.optionalSections.map((sec, idx) => (
                  <div key={sec.id} className="space-y-2 rounded-lg border border-navy-200 p-3">
                    <div className="flex items-center gap-2">
                      <Input
                        className="h-8 text-xs font-semibold"
                        value={sec.heading}
                        placeholder="e.g., Languages, Volunteer, Publications"
                        onChange={(e) =>
                          updateDraft((prev) => {
                            const next = [...prev.optionalSections];
                            next[idx] = { ...next[idx], heading: e.target.value };
                            return { ...prev, optionalSections: next };
                          })
                        }
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0"
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            optionalSections: prev.optionalSections.filter((_, i) => i !== idx),
                          }))
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-500" />
                      </Button>
                    </div>
                    <Textarea
                      rows={3}
                      className="text-xs"
                      placeholder="One bullet per line"
                      value={joinLines(sec.items)}
                      onChange={(e) =>
                        updateDraft((prev) => {
                          const next = [...prev.optionalSections];
                          next[idx] = { ...next[idx], items: splitLines(e.target.value) };
                          return { ...prev, optionalSections: next };
                        })
                      }
                    />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* CENTER PANEL: Live A4 Resume Preview */}
        <Card className="flex flex-col bg-navy-100/60">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-200 bg-white px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(templatesQuery.data ?? []).map((t) => (
                <button
                  key={t.templateKey}
                  type="button"
                  onClick={() => {
                    setTemplateKey(t.templateKey);
                    setDirty(true);
                  }}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    templateKey === t.templateKey
                      ? 'bg-indigo-600 text-white'
                      : 'bg-navy-100 text-navy-700 hover:bg-navy-200'
                  }`}
                >
                  {t.name}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => setZoom((z) => Math.max(70, z - 10))}
                aria-label="Zoom out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </Button>
              <span className="w-10 text-center text-xs font-medium text-navy-600">{zoom}%</span>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => setZoom((z) => Math.min(125, z + 10))}
                aria-label="Zoom in"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          <div className="flex max-h-[72vh] justify-center overflow-auto p-5">
            <div
              className={`min-h-[842px] w-[595px] shrink-0 origin-top rounded-sm border border-navy-200 p-8 shadow-elevated ${tplStyle.wrapper}`}
              style={{ transform: `scale(${zoom / 100})` }}
            >
              {/* Header */}
              <div className={tplStyle.header}>
                <h1 className={tplStyle.name}>{draft.personalInfo.fullName}</h1>
                {draft.personalInfo.headline && (
                  <p className={tplStyle.headline}>{draft.personalInfo.headline}</p>
                )}
                <div
                  className={`mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-neutral-600 ${
                    templateKey === 'minimal' ? 'justify-center' : ''
                  }`}
                >
                  <span>{draft.personalInfo.email}</span>
                  {draft.personalInfo.phone && <span>{draft.personalInfo.phone}</span>}
                  {draft.personalInfo.location && <span>{draft.personalInfo.location}</span>}
                  {draft.personalInfo.linkedinUrl && <span>LinkedIn</span>}
                  {draft.personalInfo.githubUrl && <span>GitHub</span>}
                  {draft.personalInfo.portfolioUrl && <span>Portfolio</span>}
                </div>
              </div>

              {/* Dynamic Sections */}
              {previewOrder.map((key) => renderPreviewSection(key))}
            </div>
          </div>
        </Card>

        {/* RIGHT PANEL: ATS Optimization Report & Suggestions */}
        <Card className="flex flex-col">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              ATS Optimization Report
            </CardTitle>
            <p className="text-[11px] text-navy-500">
              For {record.job.title} at {record.job.companyName}
            </p>
          </CardHeader>
          <Separator />
          <CardContent className="max-h-[68vh] space-y-4 overflow-y-auto pt-4 text-xs">
            {/* Core metrics */}
            <div className="space-y-3">
              {[
                ['Keyword Coverage', ats.keywordCoveragePercent],
                ['Required Skill Coverage', ats.requiredSkillCoveragePercent],
                ['Job Title Relevance', ats.jobTitleRelevancePercent],
                ['Section Completeness', ats.sectionCompletenessPercent],
                ['Readability', ats.readabilityPercent],
              ].map(([label, val]) => (
                <div key={label as string} className="space-y-1">
                  <div className="flex justify-between font-medium text-navy-800">
                    <span>{label}</span>
                    <span>{val}%</span>
                  </div>
                  <Progress value={val as number} className="h-1.5" />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-lg bg-navy-50 p-2">
                <span className="text-navy-500">Formatting</span>
                <p className="font-semibold text-emerald-700">{ats.formattingCompatibility}</p>
              </div>
              <div className="rounded-lg bg-navy-50 p-2">
                <span className="text-navy-500">Dates</span>
                <p className="font-semibold text-navy-900">{ats.dateConsistency}</p>
              </div>
              <div className="rounded-lg bg-navy-50 p-2">
                <span className="text-navy-500">Length</span>
                <p className="font-semibold text-navy-900">
                  {ats.contentWordCount} words ({ats.contentLengthStatus})
                </p>
              </div>
              <div className="rounded-lg bg-navy-50 p-2">
                <span className="text-navy-500">Headings</span>
                <p className="font-semibold text-emerald-700">Standard</p>
              </div>
            </div>

            <Separator />

            {/* Keywords */}
            {ats.matchedKeywords.length > 0 && (
              <div className="space-y-1.5">
                <h4 className="font-semibold text-emerald-800">
                  Matched Keywords ({ats.matchedKeywords.length})
                </h4>
                <div className="flex flex-wrap gap-1">
                  {ats.matchedKeywords.map((kw) => (
                    <Badge key={kw} variant="success" className="text-[10px]">
                      {kw}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {ats.missingVerifiedKeywords.length > 0 && (
              <div className="space-y-1.5">
                <h4 className="font-semibold text-amber-800">
                  Missing (Verified in Profile)
                </h4>
                <div className="flex flex-wrap gap-1">
                  {ats.missingVerifiedKeywords.map((kw) => (
                    <Badge key={kw} variant="warning" className="text-[10px]">
                      {kw}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {ats.missingProfileKeywords.length > 0 && (
              <div className="space-y-1.5">
                <h4 className="font-semibold text-navy-700">
                  Not Verified in Profile
                </h4>
                <div className="flex flex-wrap gap-1">
                  {ats.missingProfileKeywords.map((kw) => (
                    <Badge key={kw} variant="outline" className="text-[10px]">
                      {kw}
                    </Badge>
                  ))}
                </div>
                <p className="text-[10px] text-navy-400">
                  Never added automatically — verify in Candidate Profile first if you have these skills.
                </p>
              </div>
            )}

            {ats.suggestions.length > 0 && (
              <div className="space-y-1.5">
                <h4 className="font-semibold text-navy-900">Actionable Suggestions</h4>
                <ul className="space-y-1.5 text-navy-700">
                  {ats.suggestions.map((s, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="rounded-lg border border-indigo-100 bg-indigo-50/50 p-2.5 text-[10px] text-indigo-900">
              <div className="flex items-start gap-1.5">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
                <span>{ats.disclaimer}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Version History Dialog */}
      <Dialog open={showHistory} onOpenChange={setShowHistory}>
        <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Version History</DialogTitle>
            <DialogDescription>
              Saved snapshots of this job-specific resume.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            {historyQuery.isLoading ? (
              <p className="text-xs text-navy-500">Loading history…</p>
            ) : (historyQuery.data ?? []).length === 0 ? (
              <p className="text-xs text-navy-500">No history entries yet.</p>
            ) : (
              (historyQuery.data ?? []).map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between rounded-lg border border-navy-200 p-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-navy-900">
                      Version {h.versionNumber}{' '}
                      <span className="font-normal text-navy-500">
                        · {h.generationModel ?? 'user-edit'}
                      </span>
                    </p>
                    <p className="text-navy-600">{h.note ?? 'Snapshot saved'}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-navy-400">
                      {formatRelativeDate(h.createdAt)}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 text-[11px]"
                      onClick={() => {
                        setDraft(h.content);
                        setDirty(true);
                        setShowHistory(false);
                        toast.info(`Loaded v${h.versionNumber} into editor. Click Save Draft to persist.`);
                      }}
                    >
                      Restore
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
