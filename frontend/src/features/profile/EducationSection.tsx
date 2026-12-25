import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { GraduationCap, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { educationApi } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/apiClient';
import type { EducationItem } from '@/types/api';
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

const educationSchema = z
  .object({
    institution: z.string().trim().min(2, 'Institution name is required').max(160),
    degree: z.string().trim().min(2, 'Degree is required').max(120),
    specialization: z.string().trim().max(120).optional(),
    startYear: z.coerce.number().int().min(1950).max(new Date().getFullYear() + 10),
    endYear: z.string().optional(),
    isCurrent: z.boolean(),
    grade: z.string().trim().max(40).optional(),
    description: z.string().trim().max(1000).optional(),
  })
  .refine(
    (d) =>
      d.isCurrent ||
      !d.endYear ||
      d.endYear.trim() === '' ||
      Number(d.endYear) >= d.startYear,
    { message: 'End year cannot be before start year', path: ['endYear'] }
  );

type FormValues = z.infer<typeof educationSchema>;

export function EducationSection() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<EducationItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EducationItem | null>(null);

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['education'],
    queryFn: educationApi.list,
  });

  const form = useForm<FormValues>({
    resolver: zodResolver(educationSchema),
    defaultValues: {
      institution: '',
      degree: '',
      specialization: '',
      startYear: new Date().getFullYear(),
      endYear: '',
      isCurrent: false,
      grade: '',
      description: '',
    },
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['education'] });
    void queryClient.invalidateQueries({ queryKey: ['profile'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard', 'overview'] });
  };

  const saveMutation = useMutation({
    mutationFn: (values: FormValues) => {
      const payload = {
        institution: values.institution,
        degree: values.degree,
        specialization: values.specialization || null,
        startYear: Number(values.startYear),
        endYear: values.isCurrent || !values.endYear?.trim() ? null : Number(values.endYear),
        isCurrent: values.isCurrent,
        grade: values.grade || null,
        description: values.description || null,
      };
      return editing
        ? educationApi.update(editing.id, payload)
        : educationApi.create(payload);
    },
    onSuccess: () => {
      invalidate();
      setDialogOpen(false);
      setEditing(null);
      toast.success(editing ? 'Education updated' : 'Education added');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => educationApi.remove(id),
    onSuccess: () => {
      invalidate();
      setDeleteTarget(null);
      toast.success('Education record deleted');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const openCreate = () => {
    setEditing(null);
    form.reset({
      institution: '',
      degree: '',
      specialization: '',
      startYear: new Date().getFullYear() - 4,
      endYear: String(new Date().getFullYear()),
      isCurrent: false,
      grade: '',
      description: '',
    });
    setDialogOpen(true);
  };

  const openEdit = (item: EducationItem) => {
    setEditing(item);
    form.reset({
      institution: item.institution,
      degree: item.degree,
      specialization: item.specialization ?? '',
      startYear: item.startYear,
      endYear: item.endYear ? String(item.endYear) : '',
      isCurrent: item.isCurrent,
      grade: item.grade ?? '',
      description: item.description ?? '',
    });
    setDialogOpen(true);
  };

  const isCurrent = form.watch('isCurrent');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-navy-900">Education</h2>
          <p className="text-sm text-navy-500">
            Academic qualifications ordered chronologically (15% of profile completion).
          </p>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Add education
        </Button>
      </div>

      {isLoading ? (
        <Card>
          <CardContent className="flex items-center justify-center py-10 text-sm text-navy-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading education…
          </CardContent>
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <GraduationCap className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-navy-900">No education records yet</p>
            <p className="mt-1 max-w-sm text-xs text-navy-500">
              Add your degrees, diplomas, or ongoing studies to strengthen future role matching.
            </p>
            <Button variant="outline" size="sm" className="mt-4" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add your first degree
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {items.map((item) => (
            <Card key={item.id}>
              <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <GraduationCap className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-navy-900">
                        {item.degree}
                        {item.specialization ? ` · ${item.specialization}` : ''}
                      </h3>
                      {item.isCurrent && <Badge variant="success">Current</Badge>}
                    </div>
                    <p className="text-sm text-navy-700">{item.institution}</p>
                    <p className="text-xs text-navy-500">
                      {item.startYear} – {item.isCurrent ? 'Present' : item.endYear ?? '—'}
                      {item.grade ? ` · Grade/CGPA: ${item.grade}` : ''}
                    </p>
                    {item.description && (
                      <p className="pt-1 text-xs leading-relaxed text-navy-600">
                        {item.description}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button variant="ghost" size="icon" onClick={() => openEdit(item)} aria-label="Edit education">
                    <Pencil className="h-4 w-4 text-navy-500" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setDeleteTarget(item)}
                    aria-label="Delete education"
                  >
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Add / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit education' : 'Add education'}</DialogTitle>
            <DialogDescription>Enter your academic qualification details.</DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit((v) => saveMutation.mutate(v))} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="edu-institution">Institution name</Label>
              <Input id="edu-institution" placeholder="e.g., Stanford University" {...form.register('institution')} />
              {form.formState.errors.institution && (
                <p className="text-xs text-red-600">{form.formState.errors.institution.message}</p>
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="edu-degree">Degree</Label>
                <Input id="edu-degree" placeholder="e.g., B.S. / B.Tech" {...form.register('degree')} />
                {form.formState.errors.degree && (
                  <p className="text-xs text-red-600">{form.formState.errors.degree.message}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edu-spec">Specialization / Dept.</Label>
                <Input id="edu-spec" placeholder="e.g., Computer Science" {...form.register('specialization')} />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="edu-start">Start year</Label>
                <Input id="edu-start" type="number" {...form.register('startYear')} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edu-end">End year</Label>
                <Input id="edu-end" type="number" disabled={isCurrent} {...form.register('endYear')} />
                {form.formState.errors.endYear && (
                  <p className="text-xs text-red-600">{form.formState.errors.endYear.message}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edu-grade">Grade / CGPA</Label>
                <Input id="edu-grade" placeholder="e.g., 3.9 / 4.0" {...form.register('grade')} />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="edu-current"
                checked={isCurrent}
                onCheckedChange={(checked) => form.setValue('isCurrent', checked === true)}
              />
              <Label htmlFor="edu-current" className="cursor-pointer font-normal text-navy-600">
                I am currently studying here
              </Label>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edu-desc">Description (optional)</Label>
              <Textarea id="edu-desc" placeholder="Relevant coursework, honors, societies…" {...form.register('description')} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                {editing ? 'Save changes' : 'Add education'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete education record?</DialogTitle>
            <DialogDescription>
              Remove <span className="font-semibold text-navy-900">{deleteTarget?.degree}</span> at{' '}
              {deleteTarget?.institution}? This cannot be undone.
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
