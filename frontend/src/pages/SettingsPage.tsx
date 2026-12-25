import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertTriangle,
  Bell,
  Building2,
  KeyRound,
  Loader2,
  Lock,
  Save,
  Shield,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { settingsApi, tenantsApi } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/apiClient';
import { useAuth } from '@/features/auth/AuthContext';
import { formatRelativeDate } from '@/lib/utils';
import { PageHeader } from '@/components/shared/PageHeader';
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
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { NotificationPreferences, ProfileVisibility } from '@/types/api';

const workspaceNameSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Workspace name must be at least 2 characters')
    .max(120, 'Workspace name cannot exceed 120 characters'),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Z]/, 'Include at least one uppercase letter')
      .regex(/[a-z]/, 'Include at least one lowercase letter')
      .regex(/[0-9]/, 'Include at least one number'),
    confirmNewPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: 'New passwords do not match',
    path: ['confirmNewPassword'],
  });

const deleteSchema = z.object({
  password: z.string().min(1, 'Enter your password to confirm'),
  confirmation: z.literal('DELETE', {
    errorMap: () => ({ message: 'Type DELETE in uppercase to confirm' }),
  }),
});

export function SettingsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, clearSession, updateLocalTenant } = useAuth();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const tenantQuery = useQuery({
    queryKey: ['tenant', 'current'],
    queryFn: tenantsApi.getCurrent,
  });

  const membersQuery = useQuery({
    queryKey: ['tenant', 'members'],
    queryFn: tenantsApi.getMembers,
  });

  const notifQuery = useQuery({
    queryKey: ['settings', 'notifications'],
    queryFn: settingsApi.getNotifications,
  });

  const privacyQuery = useQuery({
    queryKey: ['settings', 'privacy'],
    queryFn: settingsApi.getPrivacy,
  });

  // Workspace name form
  const workspaceForm = useForm<z.infer<typeof workspaceNameSchema>>({
    resolver: zodResolver(workspaceNameSchema),
    defaultValues: { name: '' },
  });

  useEffect(() => {
    if (tenantQuery.data) {
      workspaceForm.reset({ name: tenantQuery.data.name });
    }
  }, [tenantQuery.data, workspaceForm]);

  const updateWorkspaceMutation = useMutation({
    mutationFn: (name: string) => tenantsApi.updateName(name),
    onSuccess: (updated) => {
      queryClient.setQueryData(['tenant', 'current'], updated);
      void queryClient.invalidateQueries({ queryKey: ['dashboard', 'overview'] });
      updateLocalTenant({ name: updated.name });
      workspaceForm.reset({ name: updated.name });
      toast.success('Workspace name updated');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  // Password form
  const passwordForm = useForm<z.infer<typeof passwordSchema>>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmNewPassword: '',
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: settingsApi.changePassword,
    onSuccess: (res) => {
      passwordForm.reset();
      toast.success(res.message);
      clearSession();
      navigate('/login', { replace: true });
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  // Notifications state
  const [notifPrefs, setNotifPrefs] = useState<Omit<NotificationPreferences, 'updatedAt'>>({
    emailEnabled: true,
    inAppEnabled: true,
    browserEnabled: false,
    jobMatchAlerts: true,
    applicationUpdates: true,
    weeklyDigest: false,
  });

  useEffect(() => {
    if (notifQuery.data) {
      setNotifPrefs({
        emailEnabled: notifQuery.data.emailEnabled,
        inAppEnabled: notifQuery.data.inAppEnabled,
        browserEnabled: notifQuery.data.browserEnabled,
        jobMatchAlerts: notifQuery.data.jobMatchAlerts,
        applicationUpdates: notifQuery.data.applicationUpdates,
        weeklyDigest: notifQuery.data.weeklyDigest,
      });
    }
  }, [notifQuery.data]);

  const saveNotifMutation = useMutation({
    mutationFn: settingsApi.updateNotifications,
    onSuccess: (updated) => {
      queryClient.setQueryData(['settings', 'notifications'], updated);
      toast.success('Notification preferences saved');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  // Privacy state
  const [profileVisibility, setProfileVisibility] = useState<ProfileVisibility>('PRIVATE');
  const [allowAnalytics, setAllowAnalytics] = useState(true);

  useEffect(() => {
    if (privacyQuery.data) {
      setProfileVisibility(privacyQuery.data.profileVisibility);
      setAllowAnalytics(privacyQuery.data.allowAnalytics);
    }
  }, [privacyQuery.data]);

  const savePrivacyMutation = useMutation({
    mutationFn: settingsApi.updatePrivacy,
    onSuccess: (updated) => {
      queryClient.setQueryData(['settings', 'privacy'], updated);
      toast.success('Privacy settings updated');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  // Account deletion form
  const deleteForm = useForm<z.infer<typeof deleteSchema>>({
    resolver: zodResolver(deleteSchema),
    defaultValues: { password: '', confirmation: undefined },
  });

  const deleteAccountMutation = useMutation({
    mutationFn: settingsApi.deleteAccount,
    onSuccess: (res) => {
      setDeleteDialogOpen(false);
      toast.success(res.message);
      clearSession();
      navigate('/', { replace: true });
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  return (
    <div className="space-y-6 animate-fade-in-up">
      <PageHeader
        title="Settings"
        description="Manage your workspace, security credentials, notifications, and privacy controls."
      />

      <Tabs defaultValue="account" className="w-full">
        <TabsList className="flex w-full flex-wrap justify-start gap-1 sm:w-auto">
          <TabsTrigger value="account">
            <Building2 className="h-4 w-4" />
            Account
          </TabsTrigger>
          <TabsTrigger value="security">
            <KeyRound className="h-4 w-4" />
            Password
          </TabsTrigger>
          <TabsTrigger value="notifications">
            <Bell className="h-4 w-4" />
            Notifications
          </TabsTrigger>
          <TabsTrigger value="privacy">
            <Shield className="h-4 w-4" />
            Privacy
          </TabsTrigger>
        </TabsList>

        {/* Account & Workspace */}
        <TabsContent value="account" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Workspace Details</CardTitle>
              <CardDescription>
                Each account includes an isolated workspace ready for future team collaboration.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <form
                onSubmit={workspaceForm.handleSubmit((v) =>
                  updateWorkspaceMutation.mutate(v.name)
                )}
                className="flex flex-col gap-4 sm:flex-row sm:items-end"
              >
                <div className="flex-1 space-y-1.5">
                  <Label htmlFor="workspaceName">Workspace name</Label>
                  <Input
                    id="workspaceName"
                    disabled={tenantQuery.data?.role === 'MEMBER'}
                    {...workspaceForm.register('name')}
                  />
                  {workspaceForm.formState.errors.name && (
                    <p className="text-xs text-red-600">
                      {workspaceForm.formState.errors.name.message}
                    </p>
                  )}
                </div>
                <Button
                  type="submit"
                  disabled={
                    !workspaceForm.formState.isDirty ||
                    updateWorkspaceMutation.isPending ||
                    tenantQuery.data?.role === 'MEMBER'
                  }
                >
                  {updateWorkspaceMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Save name
                </Button>
              </form>

              <Separator />

              <div className="grid gap-4 text-sm sm:grid-cols-3">
                <div className="rounded-lg border border-navy-100 bg-navy-50/50 p-3.5">
                  <p className="text-xs text-navy-500">Workspace slug</p>
                  <p className="mt-1 truncate font-mono text-xs font-medium text-navy-800">
                    {tenantQuery.data?.slug ?? '—'}
                  </p>
                </div>
                <div className="rounded-lg border border-navy-100 bg-navy-50/50 p-3.5">
                  <p className="text-xs text-navy-500">Your role</p>
                  <div className="mt-1">
                    <Badge variant="default">{tenantQuery.data?.role ?? 'OWNER'}</Badge>
                  </div>
                </div>
                <div className="rounded-lg border border-navy-100 bg-navy-50/50 p-3.5">
                  <p className="text-xs text-navy-500">Account email</p>
                  <p className="mt-1 truncate text-xs font-medium text-navy-800">{user?.email}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Users className="h-4.5 w-4.5 text-indigo-600" />
                    Workspace Members
                  </CardTitle>
                  <CardDescription className="mt-1">
                    Users authorized to access this tenant workspace.
                  </CardDescription>
                </div>
                <Badge variant="secondary">{membersQuery.data?.length ?? 0} member</Badge>
              </div>
            </CardHeader>
            <CardContent>
              <div className="divide-y divide-navy-100">
                {(membersQuery.data ?? []).map((member) => (
                  <div
                    key={member.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="text-sm font-medium text-navy-900">{member.name}</p>
                      <p className="text-xs text-navy-500">{member.email}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-navy-400">
                        Joined {formatRelativeDate(member.joinedAt)}
                      </span>
                      <Badge variant="outline">{member.role}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Danger Zone */}
          <Card className="border-red-200/90">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-red-700">
                <AlertTriangle className="h-4.5 w-4.5" />
                Danger Zone
              </CardTitle>
              <CardDescription>
                Permanently delete your account, personal workspace, and all stored preferences.
                This action cannot be undone.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
                <DialogTrigger asChild>
                  <Button variant="destructive" size="sm">
                    <Trash2 className="h-4 w-4" />
                    Delete account
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Delete your JobPilot AI account?</DialogTitle>
                    <DialogDescription>
                      This will permanently remove your account, personal workspace, profile data,
                      and active sessions. Please enter your password and type{' '}
                      <span className="font-semibold text-navy-900">DELETE</span> to confirm.
                    </DialogDescription>
                  </DialogHeader>

                  <form
                    onSubmit={deleteForm.handleSubmit((values) =>
                      deleteAccountMutation.mutate(values)
                    )}
                    className="space-y-4 pt-2"
                  >
                    <div className="space-y-1.5">
                      <Label htmlFor="delete-password">Current password</Label>
                      <Input
                        id="delete-password"
                        type="password"
                        placeholder="Enter your password"
                        {...deleteForm.register('password')}
                      />
                      {deleteForm.formState.errors.password && (
                        <p className="text-xs text-red-600">
                          {deleteForm.formState.errors.password.message}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="delete-confirm">Type DELETE to confirm</Label>
                      <Input
                        id="delete-confirm"
                        placeholder="DELETE"
                        {...deleteForm.register('confirmation')}
                      />
                      {deleteForm.formState.errors.confirmation && (
                        <p className="text-xs text-red-600">
                          {deleteForm.formState.errors.confirmation.message}
                        </p>
                      )}
                    </div>

                    <DialogFooter className="pt-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setDeleteDialogOpen(false)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        variant="destructive"
                        disabled={deleteAccountMutation.isPending}
                      >
                        {deleteAccountMutation.isPending ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Deleting…
                          </>
                        ) : (
                          'Permanently delete'
                        )}
                      </Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Password Settings */}
        <TabsContent value="security">
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle>Change Password</CardTitle>
              <CardDescription>
                Updating your password revokes all active refresh tokens and requires signing in
                again.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={passwordForm.handleSubmit((values) =>
                  changePasswordMutation.mutate(values)
                )}
                className="space-y-4"
                noValidate
              >
                <div className="space-y-1.5">
                  <Label htmlFor="currentPassword">Current password</Label>
                  <Input
                    id="currentPassword"
                    type="password"
                    autoComplete="current-password"
                    {...passwordForm.register('currentPassword')}
                  />
                  {passwordForm.formState.errors.currentPassword && (
                    <p className="text-xs text-red-600">
                      {passwordForm.formState.errors.currentPassword.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="newPassword">New password</Label>
                  <Input
                    id="newPassword"
                    type="password"
                    autoComplete="new-password"
                    {...passwordForm.register('newPassword')}
                  />
                  {passwordForm.formState.errors.newPassword && (
                    <p className="text-xs text-red-600">
                      {passwordForm.formState.errors.newPassword.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="confirmNewPassword">Confirm new password</Label>
                  <Input
                    id="confirmNewPassword"
                    type="password"
                    autoComplete="new-password"
                    {...passwordForm.register('confirmNewPassword')}
                  />
                  {passwordForm.formState.errors.confirmNewPassword && (
                    <p className="text-xs text-red-600">
                      {passwordForm.formState.errors.confirmNewPassword.message}
                    </p>
                  )}
                </div>

                <div className="flex justify-end pt-2">
                  <Button type="submit" disabled={changePasswordMutation.isPending}>
                    {changePasswordMutation.isPending ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Updating…
                      </>
                    ) : (
                      <>
                        <Lock className="h-4 w-4" />
                        Update password
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Notification Preferences */}
        <TabsContent value="notifications">
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle>Notification Preferences</CardTitle>
              <CardDescription>
                Choose which channels and alerts are enabled for your account. Stored in PostgreSQL
                and ready for Phase 2 delivery workers.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-navy-400">
                  Delivery Channels
                </p>
                {[
                  {
                    key: 'emailEnabled' as const,
                    title: 'Email notifications',
                    desc: 'Receive summaries and important account updates via email.',
                  },
                  {
                    key: 'inAppEnabled' as const,
                    title: 'In-app notifications',
                    desc: 'Display alerts inside the JobPilot AI dashboard notification center.',
                  },
                  {
                    key: 'browserEnabled' as const,
                    title: 'Browser push alerts',
                    desc: 'Opt in to desktop notifications for urgent updates.',
                  },
                ].map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-4 rounded-xl border border-navy-100 bg-navy-50/40 p-4"
                  >
                    <div>
                      <p className="text-sm font-medium text-navy-900">{item.title}</p>
                      <p className="text-xs text-navy-500">{item.desc}</p>
                    </div>
                    <Switch
                      checked={notifPrefs[item.key]}
                      onCheckedChange={(checked) =>
                        setNotifPrefs((prev) => ({ ...prev, [item.key]: checked }))
                      }
                    />
                  </div>
                ))}
              </div>

              <Separator />

              <div className="space-y-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-navy-400">
                  Alert Categories
                </p>
                {[
                  {
                    key: 'jobMatchAlerts' as const,
                    title: 'Job match alerts',
                    desc: 'Notify when future AI scoring identifies strong role matches.',
                  },
                  {
                    key: 'applicationUpdates' as const,
                    title: 'Application status updates',
                    desc: 'Alerts for reminders and status transitions in your pipeline.',
                  },
                  {
                    key: 'weeklyDigest' as const,
                    title: 'Weekly progress digest',
                    desc: 'A concise weekly summary of your job search activity.',
                  },
                ].map((item) => (
                  <div key={item.key} className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-navy-900">{item.title}</p>
                      <p className="text-xs text-navy-500">{item.desc}</p>
                    </div>
                    <Switch
                      checked={notifPrefs[item.key]}
                      onCheckedChange={(checked) =>
                        setNotifPrefs((prev) => ({ ...prev, [item.key]: checked }))
                      }
                    />
                  </div>
                ))}
              </div>

              <div className="flex justify-end border-t border-navy-100 pt-5">
                <Button
                  onClick={() => saveNotifMutation.mutate(notifPrefs)}
                  disabled={saveNotifMutation.isPending}
                >
                  {saveNotifMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Saving…
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      Save preferences
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Privacy Settings */}
        <TabsContent value="privacy">
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle>Privacy Settings</CardTitle>
              <CardDescription>
                Control how your profile and usage data are handled within your workspace.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-3">
                <Label>Profile visibility</Label>
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    {
                      value: 'PRIVATE' as const,
                      title: 'Private',
                      desc: 'Only you can view your professional profile details.',
                    },
                    {
                      value: 'WORKSPACE' as const,
                      title: 'Workspace members',
                      desc: 'Future members of your workspace can view your profile.',
                    },
                  ].map((option) => {
                    const selected = profileVisibility === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setProfileVisibility(option.value)}
                        className={`rounded-xl border p-4 text-left transition-all ${
                          selected
                            ? 'border-indigo-500 bg-indigo-50/50 ring-2 ring-indigo-500/20'
                            : 'border-navy-200 bg-white hover:bg-navy-50'
                        }`}
                      >
                        <p className="text-sm font-semibold text-navy-900">{option.title}</p>
                        <p className="mt-1 text-xs text-navy-500">{option.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <Separator />

              <div className="flex items-center justify-between gap-4 rounded-xl border border-navy-100 bg-navy-50/40 p-4">
                <div>
                  <p className="text-sm font-medium text-navy-900">Product improvement analytics</p>
                  <p className="text-xs text-navy-500">
                    Allow anonymized usage diagnostics to help improve workspace reliability.
                  </p>
                </div>
                <Switch checked={allowAnalytics} onCheckedChange={setAllowAnalytics} />
              </div>

              <div className="flex justify-end border-t border-navy-100 pt-5">
                <Button
                  onClick={() =>
                    savePrivacyMutation.mutate({ profileVisibility, allowAnalytics })
                  }
                  disabled={savePrivacyMutation.isPending}
                >
                  {savePrivacyMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Saving…
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      Save privacy settings
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
