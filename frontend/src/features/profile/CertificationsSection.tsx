import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, ExternalLink, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { certificationsApi } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/apiClient';
import type { CertificationItem } from '@/types/api';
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

export function CertificationsSection() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CertificationItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CertificationItem | null>(null);

  const [name, setName] = useState('');
  const [issuer, setIssuer] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [credentialId, setCredentialId] = useState('');
  const [credentialUrl, setCredentialUrl] = useState('');

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['certifications'],
    queryFn: certificationsApi.list,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['certifications'] });
    void queryClient.invalidateQueries({ queryKey: ['profile'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard', 'overview'] });
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: name.trim(),
        issuingOrganization: issuer.trim(),
        issueDate,
        expiryDate: expiryDate || null,
        credentialId: credentialId.trim() || null,
        credentialUrl: credentialUrl.trim() || null,
      };
      return editing
        ? certificationsApi.update(editing.id, payload)
        : certificationsApi.create(payload);
    },
    onSuccess: () => {
      invalidate();
      setDialogOpen(false);
      setEditing(null);
      toast.success(editing ? 'Certification updated' : 'Certification added');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => certificationsApi.remove(id),
    onSuccess: () => {
      invalidate();
      setDeleteTarget(null);
      toast.success('Certification deleted');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const openCreate = () => {
    setEditing(null);
    setName('');
    setIssuer('');
    setIssueDate('');
    setExpiryDate('');
    setCredentialId('');
    setCredentialUrl('');
    setDialogOpen(true);
  };

  const openEdit = (item: CertificationItem) => {
    setEditing(item);
    setName(item.name);
    setIssuer(item.issuingOrganization);
    setIssueDate(item.issueDate.slice(0, 10));
    setExpiryDate(item.expiryDate ? item.expiryDate.slice(0, 10) : '');
    setCredentialId(item.credentialId ?? '');
    setCredentialUrl(item.credentialUrl ?? '');
    setDialogOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-navy-900">Certifications</h2>
          <p className="text-sm text-navy-500">
            Verified certificates and professional licenses (10% of profile completion).
          </p>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Add certification
        </Button>
      </div>

      {isLoading ? (
        <Card>
          <CardContent className="flex items-center justify-center py-10 text-sm text-navy-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading certifications…
          </CardContent>
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Award className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-navy-900">No certifications added yet</p>
            <p className="mt-1 max-w-sm text-xs text-navy-500">
              Add cloud, security, or technical credentials with optional verification links.
            </p>
            <Button variant="outline" size="sm" className="mt-4" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add certification
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item) => (
            <Card key={item.id}>
              <CardContent className="flex items-start justify-between gap-3 p-5">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <Award className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-navy-900">{item.name}</h3>
                    <p className="text-xs font-medium text-navy-700">{item.issuingOrganization}</p>
                    <p className="text-xs text-navy-500">
                      Issued {new Date(item.issueDate).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
                      {item.expiryDate
                        ? ` · Expires ${new Date(item.expiryDate).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}`
                        : ''}
                    </p>
                    {item.credentialId && (
                      <p className="text-[11px] font-mono text-navy-400">ID: {item.credentialId}</p>
                    )}
                    {item.credentialUrl && (
                      <a
                        href={item.credentialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 pt-1 text-xs font-medium text-indigo-600 hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Verify credential
                      </a>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button variant="ghost" size="icon" onClick={() => openEdit(item)} aria-label="Edit certification">
                    <Pencil className="h-4 w-4 text-navy-500" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => setDeleteTarget(item)} aria-label="Delete certification">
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
            <DialogTitle>{editing ? 'Edit certification' : 'Add certification'}</DialogTitle>
            <DialogDescription>Record your professional license or certificate.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim() || !issuer.trim() || !issueDate) {
                toast.error('Name, issuing organization, and issue date are required.');
                return;
              }
              saveMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="cert-name">Certification name</Label>
              <Input id="cert-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="AWS Solutions Architect" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cert-issuer">Issuing organization</Label>
              <Input id="cert-issuer" value={issuer} onChange={(e) => setIssuer(e.target.value)} placeholder="Amazon Web Services" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cert-issue">Issue date</Label>
                <Input id="cert-issue" type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cert-expiry">Expiry date (optional)</Label>
                <Input id="cert-expiry" type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cert-id">Credential ID (optional)</Label>
                <Input id="cert-id" value={credentialId} onChange={(e) => setCredentialId(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cert-url">Credential URL (optional)</Label>
                <Input id="cert-url" type="url" value={credentialUrl} onChange={(e) => setCredentialUrl(e.target.value)} placeholder="https://..." />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                {editing ? 'Save changes' : 'Add certification'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete certification?</DialogTitle>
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
