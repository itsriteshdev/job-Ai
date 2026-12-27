import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, ExternalLink, Loader2, MapPin, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { savedJobsApi } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/apiClient';
import { formatRelativeDate } from '@/lib/utils';
import type { SavedJobItem, SavedJobStatus } from '@/types/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';

const STATUS_OPTIONS: Array<{ value: SavedJobStatus; label: string }> = [
  { value: 'SAVED', label: 'Saved' },
  { value: 'SHORTLISTED', label: 'Shortlisted' },
  { value: 'PREPARING', label: 'Preparing' },
  { value: 'APPLIED', label: 'Applied' },
  { value: 'ARCHIVED', label: 'Archived' },
];

export function SavedJobsTab() {
  const queryClient = useQueryClient();
  const [editingNotesId, setEditingNotesId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState('');

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['saved-jobs'],
    queryFn: savedJobsApi.list,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['saved-jobs'] });
    void queryClient.invalidateQueries({ queryKey: ['jobs'] });
  };

  const updateMutation = useMutation({
    mutationFn: ({
      jobId,
      payload,
    }: {
      jobId: string;
      payload: { notes?: string | null; status?: SavedJobStatus };
    }) => savedJobsApi.update(jobId, payload),
    onSuccess: () => {
      invalidate();
      setEditingNotesId(null);
      toast.success('Saved job updated');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const removeMutation = useMutation({
    mutationFn: (jobId: string) => savedJobsApi.remove(jobId),
    onSuccess: () => {
      invalidate();
      toast.success('Removed from saved jobs');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const startEditNotes = (item: SavedJobItem) => {
    setEditingNotesId(item.jobId);
    setNotesDraft(item.notes ?? '');
  };

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12 text-sm text-navy-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading saved jobs…
        </CardContent>
      </Card>
    );
  }

  if (items.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-16 text-center">
          <Bookmark className="mb-3 h-8 w-8 text-navy-300" />
          <p className="text-sm font-semibold text-navy-900">No saved jobs yet</p>
          <p className="mt-1 max-w-sm text-xs text-navy-500">
            Bookmark opportunities from the Discover tab to track notes and statuses here.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {items.map((item) => (
        <Card key={item.id}>
          <CardContent className="space-y-3 p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold text-navy-900">{item.job.title}</h3>
                  <Badge variant="outline">{item.job.sourceName}</Badge>
                </div>
                <p className="text-sm font-medium text-navy-700">{item.job.companyName}</p>
                <div className="flex flex-wrap items-center gap-3 text-xs text-navy-500">
                  {item.job.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {item.job.location}
                    </span>
                  )}
                  <span>Saved {formatRelativeDate(item.savedAt)}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={item.status}
                  onChange={(e) =>
                    updateMutation.mutate({
                      jobId: item.jobId,
                      payload: { status: e.target.value as SavedJobStatus },
                    })
                  }
                  className="h-9 rounded-lg border border-navy-200 bg-white px-2.5 text-xs font-medium text-navy-800 focus:border-indigo-500 focus:outline-none"
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                {item.job.jobUrl && (
                  <Button variant="outline" size="sm" asChild>
                    <a href={item.job.jobUrl} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open
                    </a>
                  </Button>
                )}

                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => removeMutation.mutate(item.jobId)}
                  aria-label="Remove saved job"
                >
                  <Trash2 className="h-4 w-4 text-red-500" />
                </Button>
              </div>
            </div>

            {editingNotesId === item.jobId ? (
              <div className="space-y-2 rounded-lg border border-navy-100 bg-navy-50/50 p-3">
                <Textarea
                  rows={2}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Add personal notes, referral contacts, or follow-up details…"
                />
                <div className="flex justify-end gap-2">
                  <Button variant="outline" size="sm" onClick={() => setEditingNotesId(null)}>
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    onClick={() =>
                      updateMutation.mutate({
                        jobId: item.jobId,
                        payload: { notes: notesDraft.trim() || null },
                      })
                    }
                  >
                    Save notes
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-navy-100 bg-navy-50/40 px-3 py-2 text-xs text-navy-600">
                <span>{item.notes || 'No notes added yet.'}</span>
                <button
                  type="button"
                  onClick={() => startEditNotes(item)}
                  className="shrink-0 font-medium text-indigo-600 hover:underline"
                >
                  {item.notes ? 'Edit notes' : 'Add notes'}
                </button>
              </div>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
