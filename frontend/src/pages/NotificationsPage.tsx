import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Bell, Settings } from 'lucide-react';
import { notificationsApi } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/apiClient';
import { formatRelativeDate } from '@/lib/utils';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function NotificationsPage() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['notifications', 'list'],
    queryFn: () => notificationsApi.list(25),
  });

  return (
    <div className="space-y-6 animate-fade-in-up">
      <PageHeader
        title="Notifications"
        description="View workspace alerts and manage how JobPilot AI keeps you informed."
        badge={
          <Badge variant="secondary">{data?.unreadCount ?? 0} unread</Badge>
        }
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link to="/dashboard/settings">
              <Settings className="h-4 w-4" />
              Preferences
            </Link>
          </Button>
        }
      />

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
      ) : isError ? (
        <Card className="border-red-200 bg-red-50/40">
          <CardContent className="flex items-center gap-3 py-8 text-sm text-red-700">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{getApiErrorMessage(error, 'Failed to load notifications.')}</span>
          </CardContent>
        </Card>
      ) : !data || data.notifications.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-100 bg-indigo-50 text-indigo-600">
              <Bell className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-semibold text-navy-900">No notifications yet</h2>
            <p className="mt-2 max-w-md text-sm text-navy-500">
              Your tenant-scoped notification feed is live and connected to PostgreSQL. Alerts will
              appear here when job matching, application reminders, and system events run in later
              phases.
            </p>
            <Button variant="outline" className="mt-6" asChild>
              <Link to="/dashboard/settings">Configure alert channels</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="divide-y divide-navy-100 p-0">
            {data.notifications.map((item) => (
              <div key={item.id} className="flex items-start justify-between gap-4 p-5">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-navy-900">{item.title}</p>
                    {!item.readAt && <Badge variant="default">New</Badge>}
                  </div>
                  <p className="text-sm text-navy-600">{item.message}</p>
                </div>
                <span className="shrink-0 text-xs text-navy-400">
                  {formatRelativeDate(item.createdAt)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
