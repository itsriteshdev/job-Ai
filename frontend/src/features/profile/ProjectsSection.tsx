import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  FolderGit2,
  Github,
  Loader2,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { projectsApi } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/apiClient';
import type { ProjectItem } from '@/types/api';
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
import { Textarea } from '@/components/ui/textarea';

export function ProjectsSection() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProjectItem | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [role, setRole] = useState('');
  const [technologies, setTechnologies] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [liveUrl, setLiveUrl] = useState('');
  const [achievements, setAchievements] = useState('');

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['projects'],
    queryFn: projectsApi.list,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['projects'] });
    void queryClient.invalidateQueries({ queryKey: ['profile'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard', 'overview'] });
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        role: role.trim() || null,
        technologies: technologies.split(',').map((s) => s.trim()).filter(Boolean),
        githubUrl: githubUrl.trim() || null,
        liveUrl: liveUrl.trim() || null,
        achievements: achievements.split('\n').map((s) => s.trim()).filter(Boolean),
      };
      return editing ? projectsApi.update(editing.id, payload) : projectsApi.create(payload);
    },
    onSuccess: () => {
      invalidate();
      setDialogOpen(false);
      setEditing(null);
      toast.success(editing ? 'Project updated' : 'Project added');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const reorderMutation = useMutation({
    mutationFn: (orderedIds: string[]) => projectsApi.reorder(orderedIds),
    onSuccess: (updated) => {
      queryClient.setQueryData(['projects'], updated);
      toast.success('Project order updated');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => projectsApi.remove(id),
    onSuccess: () => {
      invalidate();
      setDeleteTarget(null);
      toast.success('Project deleted');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const move = (index: number, direction: -1 | 1) => {
    const next = [...items];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    reorderMutation.mutate(next.map((p) => p.id));
  };

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setRole('');
    setTechnologies('');
    setGithubUrl('');
    setLiveUrl('');
    setAchievements('');
    setDialogOpen(true);
  };

  const openEdit = (item: ProjectItem) => {
    setEditing(item);
    setName(item.name);
    setDescription(item.description);
    setRole(item.role ?? '');
    setTechnologies(item.technologies.join(', '));
    setGithubUrl(item.githubUrl ?? '');
    setLiveUrl(item.liveUrl ?? '');
    setAchievements(item.achievements.join('\n'));
    setDialogOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-navy-900">Projects</h2>
          <p className="text-sm text-navy-500">
            Personal and academic projects, reorderable in priority order (15% of completion).
          </p>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Add project
        </Button>
      </div>

      {isLoading ? (
        <Card>
          <CardContent className="flex items-center justify-center py-10 text-sm text-navy-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading projects…
          </CardContent>
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <FolderGit2 className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-navy-900">No projects added yet</p>
            <p className="mt-1 max-w-sm text-xs text-navy-500">
              Highlight your GitHub repositories, deployed apps, and engineering outcomes.
            </p>
            <Button variant="outline" size="sm" className="mt-4" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add your first project
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item, idx) => (
            <Card key={item.id} className="flex flex-col">
              <CardContent className="flex flex-1 flex-col p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-navy-900">{item.name}</h3>
                    {item.role && <p className="text-xs text-indigo-600">{item.role}</p>}
                  </div>
                  <div className="flex items-center gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      disabled={idx === 0 || reorderMutation.isPending}
                      onClick={() => move(idx, -1)}
                      aria-label="Move project up"
                    >
                      <ArrowUp className="h-3.5 w-3.5 text-navy-500" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      disabled={idx === items.length - 1 || reorderMutation.isPending}
                      onClick={() => move(idx, 1)}
                      aria-label="Move project down"
                    >
                      <ArrowDown className="h-3.5 w-3.5 text-navy-500" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(item)} aria-label="Edit project">
                      <Pencil className="h-3.5 w-3.5 text-navy-500" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setDeleteTarget(item)} aria-label="Delete project">
                      <Trash2 className="h-3.5 w-3.5 text-red-500" />
                    </Button>
                  </div>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-navy-600">{item.description}</p>

                {item.technologies.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {item.technologies.map((tech) => (
                      <Badge key={tech} variant="outline" className="text-[11px]">
                        {tech}
                      </Badge>
                    ))}
                  </div>
                )}

                {(item.githubUrl || item.liveUrl) && (
                  <div className="mt-auto flex flex-wrap items-center gap-4 pt-4 text-xs font-medium">
                    {item.githubUrl && (
                      <a
                        href={item.githubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-navy-700 hover:text-indigo-600"
                      >
                        <Github className="h-3.5 w-3.5" />
                        Repository
                      </a>
                    )}
                    {item.liveUrl && (
                      <a
                        href={item.liveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-indigo-600 hover:text-indigo-700"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Live Demo
                      </a>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit project' : 'Add project'}</DialogTitle>
            <DialogDescription>Share your personal or academic engineering projects.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim() || description.trim().length < 5) {
                toast.error('Project name and description (5+ chars) are required.');
                return;
              }
              saveMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="proj-name">Project name</Label>
                <Input id="proj-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="JobPilot AI" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="proj-role">Your role (optional)</Label>
                <Input id="proj-role" value={role} onChange={(e) => setRole(e.target.value)} placeholder="Lead Full-Stack Developer" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="proj-desc">Description</Label>
              <Textarea id="proj-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe the problem, architecture, and impact…" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="proj-tech">Technologies (comma-separated)</Label>
              <Input id="proj-tech" value={technologies} onChange={(e) => setTechnologies(e.target.value)} placeholder="React, TypeScript, Prisma, PostgreSQL" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="proj-gh">GitHub URL</Label>
                <Input id="proj-gh" type="url" value={githubUrl} onChange={(e) => setGithubUrl(e.target.value)} placeholder="https://github.com/..." />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="proj-live">Live URL</Label>
                <Input id="proj-live" type="url" value={liveUrl} onChange={(e) => setLiveUrl(e.target.value)} placeholder="https://..." />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="proj-ach">Key achievements (one per line)</Label>
              <Textarea id="proj-ach" value={achievements} onChange={(e) => setAchievements(e.target.value)} placeholder="Reached 99.9% uptime across pilot users" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                {editing ? 'Save changes' : 'Add project'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete project?</DialogTitle>
            <DialogDescription>
              Remove <span className="font-semibold text-navy-900">{deleteTarget?.name}</span>?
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
