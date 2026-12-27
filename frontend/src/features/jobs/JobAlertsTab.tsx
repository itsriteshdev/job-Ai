import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { jobAlertsApi } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/apiClient';
import type { AlertFrequency, JobAlertItem, RemoteType } from '@/types/api';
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
import { Switch } from '@/components/ui/switch';

export function JobAlertsTab() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<JobAlertItem | null>(null);

  const [alertName, setAlertName] = useState('');
  const [keywords, setKeywords] = useState('');
  const [locations, setLocations] = useState('');
  const [remotePref, setRemotePref] = useState<'' | RemoteType>('');
  const [expLevel, setExpLevel] = useState('');
  const [frequency, setFrequency] = useState<AlertFrequency>('DAILY');

  const { data: alerts = [], isLoading } = useQuery({
    queryKey: ['job-alerts'],
    queryFn: jobAlertsApi.list,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['job-alerts'] });
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        alertName: alertName.trim(),
        keywords: keywords.split(',').map((s) => s.trim()).filter(Boolean),
        locations: locations.split(',').map((s) => s.trim()).filter(Boolean),
        employmentTypes: [] as never[],
        remotePreference: remotePref || null,
        experienceLevel: expLevel || null,
        frequency,
      };
      return editing
        ? jobAlertsApi.update(editing.id, { ...payload, isActive: editing.isActive })
        : jobAlertsApi.create(payload);
    },
    onSuccess: () => {
      invalidate();
      setDialogOpen(false);
      setEditing(null);
      toast.success(editing ? 'Job alert updated' : 'Job alert created');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const toggleMutation = useMutation({
    mutationFn: (id: string) => jobAlertsApi.toggle(id),
    onSuccess: () => {
      invalidate();
      toast.success('Alert status updated');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => jobAlertsApi.remove(id),
    onSuccess: () => {
      invalidate();
      toast.success('Job alert deleted');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const openCreate = () => {
    setEditing(null);
    setAlertName('');
    setKeywords('');
    setLocations('');
    setRemotePref('');
    setExpLevel('');
    setFrequency('DAILY');
    setDialogOpen(true);
  };

  const openEdit = (item: JobAlertItem) => {
    setEditing(item);
    setAlertName(item.alertName);
    setKeywords(item.keywords.join(', '));
    setLocations(item.locations.join(', '));
    setRemotePref(item.remotePreference ?? '');
    setExpLevel(item.experienceLevel ?? '');
    setFrequency(item.frequency);
    setDialogOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-navy-900">Personalized Job Alerts</h2>
          <p className="text-xs text-navy-500">
            Receive in-workspace notifications whenever newly ingested or submitted jobs match your criteria.
          </p>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          New alert
        </Button>
      </div>

      {isLoading ? (
        <Card>
          <CardContent className="flex items-center justify-center py-12 text-sm text-navy-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading alerts…
          </CardContent>
        </Card>
      ) : alerts.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <Bell className="mb-3 h-8 w-8 text-navy-300" />
            <p className="text-sm font-semibold text-navy-900">No job alerts configured</p>
            <p className="mt-1 max-w-sm text-xs text-navy-500">
              Create an alert with target keywords and preferred locations to automatically flag matching roles.
            </p>
            <Button variant="outline" size="sm" className="mt-4" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Create alert
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {alerts.map((alert) => (
            <Card key={alert.id}>
              <CardContent className="space-y-3 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-navy-900">{alert.alertName}</h3>
                      <Badge variant={alert.isActive ? 'success' : 'secondary'}>
                        {alert.isActive ? 'Active' : 'Paused'}
                      </Badge>
                    </div>
                    <p className="text-xs text-navy-500">Frequency: {alert.frequency}</p>
                  </div>
                  <Switch
                    checked={alert.isActive}
                    onCheckedChange={() => toggleMutation.mutate(alert.id)}
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {alert.keywords.map((kw) => (
                    <Badge key={kw} variant="default" className="text-[11px]">
                      {kw}
                    </Badge>
                  ))}
                  {alert.locations.map((loc) => (
                    <Badge key={loc} variant="outline" className="text-[11px]">
                      {loc}
                    </Badge>
                  ))}
                  {alert.remotePreference && (
                    <Badge variant="secondary" className="text-[11px]">
                      {alert.remotePreference}
                    </Badge>
                  )}
                  {alert.experienceLevel && (
                    <Badge variant="secondary" className="text-[11px]">
                      {alert.experienceLevel}
                    </Badge>
                  )}
                </div>

                <div className="flex justify-end gap-1 border-t border-navy-100 pt-2">
                  <Button variant="ghost" size="icon" onClick={() => openEdit(alert)} aria-label="Edit alert">
                    <Pencil className="h-4 w-4 text-navy-500" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => deleteMutation.mutate(alert.id)} aria-label="Delete alert">
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit job alert' : 'Create job alert'}</DialogTitle>
            <DialogDescription>
              Jobs added to your workspace will be checked against these filters.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!alertName.trim()) {
                toast.error('Alert name is required');
                return;
              }
              saveMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="alert-name">Alert name</Label>
              <Input id="alert-name" value={alertName} onChange={(e) => setAlertName(e.target.value)} placeholder="Senior React & Node Roles" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="alert-keywords">Keywords (comma-separated)</Label>
              <Input id="alert-keywords" value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="React, TypeScript, Node.js" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="alert-locations">Locations (comma-separated)</Label>
              <Input id="alert-locations" value={locations} onChange={(e) => setLocations(e.target.value)} placeholder="Remote, Bengaluru, San Francisco" />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="alert-remote">Remote</Label>
                <select
                  id="alert-remote"
                  value={remotePref}
                  onChange={(e) => setRemotePref(e.target.value as '' | RemoteType)}
                  className="flex h-10 w-full rounded-lg border border-navy-200 bg-white px-2.5 text-xs"
                >
                  <option value="">Any</option>
                  <option value="REMOTE">Remote</option>
                  <option value="HYBRID">Hybrid</option>
                  <option value="ONSITE">On-site</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="alert-exp">Experience</Label>
                <select
                  id="alert-exp"
                  value={expLevel}
                  onChange={(e) => setExpLevel(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-navy-200 bg-white px-2.5 text-xs"
                >
                  <option value="">Any</option>
                  <option value="entry">Entry (0–2y)</option>
                  <option value="mid">Mid (2–5y)</option>
                  <option value="senior">Senior (5–9y)</option>
                  <option value="lead">Lead (8+y)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="alert-freq">Frequency</Label>
                <select
                  id="alert-freq"
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as AlertFrequency)}
                  className="flex h-10 w-full rounded-lg border border-navy-200 bg-white px-2.5 text-xs"
                >
                  <option value="INSTANT">Instant</option>
                  <option value="DAILY">Daily</option>
                  <option value="WEEKLY">Weekly</option>
                </select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                {editing ? 'Save alert' : 'Create alert'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
