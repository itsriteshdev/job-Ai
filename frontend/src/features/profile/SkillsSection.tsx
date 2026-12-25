import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, Pencil, Plus, Search, ShieldAlert, Trash2, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { skillsApi } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/apiClient';
import type { CandidateSkillItem, SkillCategory, SkillLevel } from '@/types/api';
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

const CATEGORY_LABELS: Record<SkillCategory, string> = {
  PROGRAMMING_LANGUAGE: 'Programming Languages',
  FRAMEWORK: 'Frameworks',
  DATABASE: 'Databases',
  TOOL: 'Tools & Cloud',
  TECHNICAL: 'Technical Skills',
  SOFT_SKILL: 'Soft Skills',
};

const LEVEL_LABELS: Record<SkillLevel, string> = {
  BEGINNER: 'Beginner',
  INTERMEDIATE: 'Intermediate',
  ADVANCED: 'Advanced',
  EXPERT: 'Expert',
};

export function SkillsSection() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState<SkillCategory | 'ALL'>('ALL');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CandidateSkillItem | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<SkillCategory>('TECHNICAL');
  const [level, setLevel] = useState<SkillLevel>('INTERMEDIATE');
  const [years, setYears] = useState('');
  const [isVerified, setIsVerified] = useState(true);

  const { data: skills = [], isLoading } = useQuery({
    queryKey: ['skills'],
    queryFn: () => skillsApi.list(),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['skills'] });
    void queryClient.invalidateQueries({ queryKey: ['profile'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard', 'overview'] });
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const yearsNum = years.trim() === '' ? null : Number(years);
      if (editing) {
        return skillsApi.update(editing.id, {
          category,
          level,
          yearsExperience: yearsNum,
          isVerified,
        });
      }
      return skillsApi.create({
        name: name.trim(),
        category,
        level,
        yearsExperience: yearsNum,
        isVerified,
      });
    },
    onSuccess: () => {
      invalidate();
      setDialogOpen(false);
      setEditing(null);
      toast.success(editing ? 'Skill updated' : 'Skill added');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const verifyMutation = useMutation({
    mutationFn: (id: string) => skillsApi.update(id, { isVerified: true }),
    onSuccess: () => {
      invalidate();
      toast.success('Skill verified');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => skillsApi.remove(id),
    onSuccess: () => {
      invalidate();
      toast.success('Skill removed');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return skills.filter((s) => {
      const matchesCat = filterCategory === 'ALL' || s.category === filterCategory;
      const matchesQ = !q || s.name.toLowerCase().includes(q);
      return matchesCat && matchesQ;
    });
  }, [skills, search, filterCategory]);

  const grouped = useMemo(() => {
    const map = new Map<SkillCategory, CandidateSkillItem[]>();
    for (const item of filtered) {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setCategory('TECHNICAL');
    setLevel('INTERMEDIATE');
    setYears('');
    setIsVerified(true);
    setDialogOpen(true);
  };

  const openEdit = (item: CandidateSkillItem) => {
    setEditing(item);
    setName(item.name);
    setCategory(item.category);
    setLevel(item.level);
    setYears(item.yearsExperience !== null ? String(item.yearsExperience) : '');
    setIsVerified(item.isVerified);
    setDialogOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-navy-900">Skills</h2>
          <p className="text-sm text-navy-500">
            Organize and verify your skills. Only verified skills count toward profile completion (20%).
          </p>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Add skill
        </Button>
      </div>

      {/* Search & Category Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative max-w-xs flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
          <Input
            placeholder="Search skills…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['ALL', ...Object.keys(CATEGORY_LABELS)] as Array<'ALL' | SkillCategory>).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCategory(cat)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                filterCategory === cat
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : 'border-navy-200 bg-white text-navy-600 hover:bg-navy-50'
              }`}
            >
              {cat === 'ALL' ? 'All' : CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <Card>
          <CardContent className="flex items-center justify-center py-10 text-sm text-navy-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading skills…
          </CardContent>
        </Card>
      ) : grouped.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Wrench className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-navy-900">
              {skills.length === 0 ? 'No skills added yet' : 'No skills match your filter'}
            </p>
            <p className="mt-1 max-w-sm text-xs text-navy-500">
              Add languages, frameworks, databases, tools, or soft skills. Duplicates are prevented automatically.
            </p>
            {skills.length === 0 && (
              <Button variant="outline" size="sm" className="mt-4" onClick={openCreate}>
                <Plus className="h-4 w-4" />
                Add your first skill
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {grouped.map(([cat, list]) => (
            <Card key={cat}>
              <CardContent className="p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-navy-500">
                    {CATEGORY_LABELS[cat]}
                  </h3>
                  <Badge variant="secondary">{list.length}</Badge>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  {list.map((skill) => (
                    <div
                      key={skill.id}
                      className={`group flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${
                        skill.isVerified
                          ? 'border-navy-200 bg-white'
                          : 'border-amber-200 bg-amber-50/60'
                      }`}
                    >
                      {skill.isVerified ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                      )}
                      <span className="font-medium text-navy-900">{skill.name}</span>
                      <span className="text-[11px] text-navy-500">
                        {LEVEL_LABELS[skill.level]}
                        {skill.yearsExperience !== null ? ` · ${skill.yearsExperience}y` : ''}
                      </span>
                      {!skill.isVerified && (
                        <button
                          type="button"
                          onClick={() => verifyMutation.mutate(skill.id)}
                          className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 hover:bg-amber-200/70"
                        >
                          Verify
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEdit(skill)}
                        className="text-navy-400 hover:text-indigo-600"
                        aria-label={`Edit ${skill.name}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteMutation.mutate(skill.id)}
                        className="text-navy-400 hover:text-red-600"
                        aria-label={`Remove ${skill.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit skill' : 'Add skill'}</DialogTitle>
            <DialogDescription>
              Categorize your skill and confirm your experience level.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!editing && !name.trim()) {
                toast.error('Skill name is required');
                return;
              }
              saveMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="skill-name">Skill name</Label>
              <Input
                id="skill-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., TypeScript, PostgreSQL, Leadership"
                disabled={Boolean(editing)}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="skill-category">Category</Label>
                <select
                  id="skill-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as SkillCategory)}
                  className="flex h-10 w-full rounded-lg border border-navy-200 bg-white px-3 text-sm text-navy-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  {(Object.keys(CATEGORY_LABELS) as SkillCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="skill-level">Experience level</Label>
                <select
                  id="skill-level"
                  value={level}
                  onChange={(e) => setLevel(e.target.value as SkillLevel)}
                  className="flex h-10 w-full rounded-lg border border-navy-200 bg-white px-3 text-sm text-navy-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  {(Object.keys(LEVEL_LABELS) as SkillLevel[]).map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {LEVEL_LABELS[lvl]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="skill-years">Years of experience (optional)</Label>
              <Input
                id="skill-years"
                type="number"
                step="0.5"
                min="0"
                max="50"
                placeholder="e.g., 3"
                value={years}
                onChange={(e) => setYears(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="skill-verified"
                checked={isVerified}
                onCheckedChange={(checked) => setIsVerified(checked === true)}
              />
              <Label htmlFor="skill-verified" className="cursor-pointer font-normal text-navy-600">
                Mark as verified skill
              </Label>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                {editing ? 'Save changes' : 'Add skill'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
