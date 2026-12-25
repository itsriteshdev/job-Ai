import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Briefcase, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { experienceApi } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/apiClient';
import type { EmploymentType, ExperienceItem } from '@/types/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { Textarea } from '@/components/ui/textarea';

const TYPE_LABELS: Record<EmploymentType, string> = {
  FULL_TIME: 'Full-time',
  PART_TIME: 'Part-time',
  INTERNSHIP: 'Internship',
  FREELANCE: 'Freelance',
  CONTRACT: 'Contract',
};

function formatDateInput(iso: string | null): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}

function formatMonthYear(iso: string | null): string {
  if (!iso) return 'Present';
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
}

export function ExperienceSection() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ExperienceItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ExperienceItem | null>(null);

  const [company, setCompany] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('FULL_TIME');
  const [location, setLocation] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isCurrent, setIsCurrent] = useState(false);
  const [responsibilities, setResponsibilities] = useState('');
  const [achievements, setAchievements] = useState('');
  const [technologies, setTechnologies] = useState('');

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['experience'],
    queryFn: experienceApi.list,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['experience'] });
    void queryClient.invalidateQueries({ queryKey: ['profile'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard', 'overview'] });
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        company: company.trim(),
        jobTitle: jobTitle.trim(),
        employmentType,
        location: location.trim() || null,
        startDate,
        endDate: isCurrent || !endDate ? null : endDate,
        isCurrent,
        responsibilities: responsibilities
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        achievements: achievements
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        technologies: technologies
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      };
      return editing
        ? experienceApi.update(editing.id, payload)
        : experienceApi.create(payload);
    },
    onSuccess: () => {
      invalidate();
      setDialogOpen(false);
      setEditing(null);
      toast.success(editing ? 'Experience updated' : 'Experience added');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => experienceApi.remove(id),
    onSuccess: () => {
      invalidate();
      setDeleteTarget(null);
      toast.success('Experience deleted');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const openCreate = () => {
    setEditing(null);
    setCompany('');
    setJobTitle('');
    setEmploymentType('FULL_TIME');
    setLocation('');
    setStartDate('');
    setEndDate('');
    setIsCurrent(false);
    setResponsibilities('');
    setAchievements('');
    setTechnologies('');
    setDialogOpen(true);
  };

  const openEdit = (item: ExperienceItem) => {
    setEditing(item);
    setCompany(item.company);
    setJobTitle(item.jobTitle);
    setEmploymentType(item.employmentType);
    setLocation(item.location ?? '');
    setStartDate(formatDateInput(item.startDate));
    setEndDate(formatDateInput(item.endDate));
    setIsCurrent(item.isCurrent);
    setResponsibilities(item.responsibilities.join('\n'));
    setAchievements(item.achievements.join('\n'));
    setTechnologies(item.technologies.join(', '));
    setDialogOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-navy-900">Experience</h2>
          <p className="text-sm text-navy-500">
            Internships, freelance work, and full-time roles (15% of profile completion).
          </p>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Add experience
        </Button>
      </div>

      {isLoading ? (
        <Card>
          <CardContent className="flex items-center justify-center py-10 text-sm text-navy-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading experience…
          </CardContent>
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Briefcase className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-navy-900">No experience records yet</p>
            <p className="mt-1 max-w-sm text-xs text-navy-500">
              Add internships, freelance engagements, or full-time positions to build your timeline.
            </p>
            <Button variant="outline" size="sm" className="mt-4" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add experience
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="relative space-y-4 border-l-2 border-navy-200 pl-6">
          {items.map((item) => (
            <div key={item.id} className="relative">
              <span className="absolute -left-[31px] top-5 h-3 w-3 rounded-full border-2 border-white bg-indigo-600 ring-2 ring-indigo-100" />
              <Card>
                <CardContent className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-navy-900">{item.jobTitle}</h3>
                        <Badge variant="default">{TYPE_LABELS[item.employmentType]}</Badge>
                        {item.isCurrent && <Badge variant="success">Current</Badge>}
                      </div>
                      <p className="text-sm font-medium text-navy-700">
                        {item.company}
                        {item.location ? ` · ${item.location}` : ''}
                      </p>
                      <p className="text-xs text-navy-500">
                        {formatMonthYear(item.startDate)} – {item.isCurrent ? 'Present' : formatMonthYear(item.endDate)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(item)} aria-label="Edit experience">
                        <Pencil className="h-4 w-4 text-navy-500" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => setDeleteTarget(item)} aria-label="Delete experience">
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                    </div>
                  </div>

                  {item.responsibilities.length > 0 && (
                    <div className="mt-3">
                      <p className="text-xs font-semibold text-navy-700">Responsibilities</p>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-navy-600">
                        {item.responsibilities.map((r, idx) => (
                          <li key={idx}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {item.achievements.length > 0 && (
                    <div className="mt-3">
                      <p className="text-xs font-semibold text-navy-700">Key Achievements</p>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-navy-600">
                        {item.achievements.map((a, idx) => (
                          <li key={idx}>{a}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {item.technologies.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {item.technologies.map((tech) => (
                        <Badge key={tech} variant="outline" className="text-[11px]">
                          {tech}
                        </Badge>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit experience' : 'Add experience'}</DialogTitle>
            <DialogDescription>Document internships, freelance work, or full-time roles.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!company.trim() || !jobTitle.trim() || !startDate) {
                toast.error('Company, job title, and start date are required.');
                return;
              }
              saveMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="exp-company">Company</Label>
                <Input id="exp-company" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Acme Corp" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exp-title">Job title</Label>
                <Input id="exp-title" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="Software Engineer Intern" />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="exp-type">Employment type</Label>
                <select
                  id="exp-type"
                  value={employmentType}
                  onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                  className="flex h-10 w-full rounded-lg border border-navy-200 bg-white px-3 text-sm text-navy-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  {(Object.keys(TYPE_LABELS) as EmploymentType[]).map((t) => (
                    <option key={t} value={t}>
                      {TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exp-location">Location</Label>
                <Input id="exp-location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Remote / New York, NY" />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="exp-start">Start date</Label>
                <Input id="exp-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exp-end">End date</Label>
                <Input id="exp-end" type="date" value={endDate} disabled={isCurrent} onChange={(e) => setEndDate(e.target.value)} />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox id="exp-current" checked={isCurrent} onCheckedChange={(c) => setIsCurrent(c === true)} />
              <Label htmlFor="exp-current" className="cursor-pointer font-normal text-navy-600">
                I currently work here
              </Label>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exp-resp">Responsibilities (one per line)</Label>
              <Textarea id="exp-resp" value={responsibilities} onChange={(e) => setResponsibilities(e.target.value)} placeholder="Built REST APIs with Express and Prisma&#10;Collaborated with product designers" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exp-ach">Achievements (one per line)</Label>
              <Textarea id="exp-ach" value={achievements} onChange={(e) => setAchievements(e.target.value)} placeholder="Reduced API p95 latency by 35%" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exp-tech">Technologies used (comma-separated)</Label>
              <Input id="exp-tech" value={technologies} onChange={(e) => setTechnologies(e.target.value)} placeholder="TypeScript, React, PostgreSQL" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                {editing ? 'Save changes' : 'Add experience'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete experience?</DialogTitle>
            <DialogDescription>
              Remove <span className="font-semibold text-navy-900">{deleteTarget?.jobTitle}</span> at{' '}
              {deleteTarget?.company}?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
