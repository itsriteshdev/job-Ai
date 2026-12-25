import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ArrowRight,
  Bell,
  Briefcase,
  FileText,
  Info,
  RefreshCw,
  Search,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { dashboardApi } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/apiClient';
import { formatRelativeDate } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <Card key={i}>
            <CardContent className="p-5 space-y-3">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-3 w-36" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-72 rounded-xl lg:col-span-2" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    </div>
  );
}

export function DashboardOverviewPage() {
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['dashboard', 'overview'],
    queryFn: dashboardApi.getOverview,
  });

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  if (isError || !data) {
    return (
      <Card className="border-red-200 bg-red-50/40">
        <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
          <AlertCircle className="h-8 w-8 text-red-500" />
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-navy-900">
              Unable to load dashboard overview
            </h2>
            <p className="text-sm text-navy-600">{getApiErrorMessage(error)}</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            <RefreshCw className="h-4 w-4" />
            Try again
          </Button>
        </CardContent>
      </Card>
    );
  }

  const statCards = [
    {
      label: 'Total Jobs Discovered',
      value: data.stats.jobsDiscovered,
      helper: 'Awaiting authorized job sources',
      icon: Search,
      accent: 'text-indigo-600 bg-indigo-50',
      to: '/dashboard/jobs',
    },
    {
      label: 'Matched Jobs',
      value: data.stats.matchedJobs,
      helper: 'AI matching arrives in Phase 2',
      icon: Sparkles,
      accent: 'text-violet-600 bg-violet-50',
      to: '/dashboard/matching',
    },
    {
      label: 'Resumes Uploaded',
      value: data.stats.resumesGenerated,
      helper: 'Manage PDF/DOCX & AI extraction',
      icon: FileText,
      accent: 'text-sky-600 bg-sky-50',
      to: '/dashboard/resumes',
    },
    {
      label: 'Applications Submitted',
      value: data.stats.applicationsSubmitted,
      helper: 'No applications tracked yet',
      icon: Briefcase,
      accent: 'text-emerald-600 bg-emerald-50',
      to: '/dashboard/applications',
    },
  ];

  const hasApplications = data.applicationStatusBreakdown.some((item) => item.count > 0);

  return (
    <div className="space-y-6 animate-fade-in-up">
      {/* Header / Welcome */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">
              {data.greeting}
            </h1>
            <Badge variant="outline">{data.workspace.name}</Badge>
          </div>
          <p className="text-sm text-navy-500">
            Here&apos;s the live status of your JobPilot AI workspace.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button size="sm" asChild>
            <Link to="/dashboard/profile">
              <UserCheck className="h-4 w-4" />
              Edit Profile
            </Link>
          </Button>
        </div>
      </div>

      {/* Phase 1 Transparency Banner */}
      <div className="flex items-start gap-3 rounded-xl border border-indigo-200/70 bg-indigo-50/50 px-4 py-3 text-sm text-indigo-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
        <p className="leading-relaxed">
          <span className="font-semibold">Phase 2 Active:</span> Candidate profile management,
          weighted completion tracking, resume uploads, and Gemini AI extraction are live. Job
          discovery, matching, and application tracking arrive in subsequent phases.
        </p>
      </div>

      {/* Profile Completion Prompt */}
      {data.profileCompletion.percentage < 100 && (
        <Card className="border-navy-200/90 bg-white">
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex-1 space-y-2">
              <div className="flex items-center justify-between gap-4 sm:justify-start">
                <p className="text-sm font-semibold text-navy-900">
                  Complete your professional profile
                </p>
                <Badge variant="default">{data.profileCompletion.percentage}% complete</Badge>
              </div>
              <Progress value={data.profileCompletion.percentage} className="max-w-md" />
              <p className="text-xs text-navy-500">
                {data.profileCompletion.completedCount} of {data.profileCompletion.totalCount}{' '}
                profile fields completed. Add your headline, phone, location, and bio so AI
                matching is ready later.
              </p>
            </div>
            <Button variant="subtle" size="sm" asChild>
              <Link to="/dashboard/profile">
                Finish profile
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((stat) => {
          const Icon = stat.icon;
          return (
            <Link key={stat.label} to={stat.to} className="group block">
              <Card className="h-full transition-all duration-150 group-hover:border-indigo-200 group-hover:shadow-soft">
                <CardContent className="p-5">
                  <div className="flex items-start justify-between">
                    <p className="text-xs font-medium text-navy-500">{stat.label}</p>
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-lg ${stat.accent}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-3 text-3xl font-bold tracking-tight text-navy-900">
                    {stat.value}
                  </p>
                  <p className="mt-1.5 text-xs text-navy-400">{stat.helper}</p>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Main Grid: Chart + Job Match Summary */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-start justify-between space-y-0">
            <div className="space-y-1">
              <CardTitle>Application Status</CardTitle>
              <CardDescription>
                Pipeline distribution across application stages in this workspace.
              </CardDescription>
            </div>
            <Badge variant="outline">Live DB State</Badge>
          </CardHeader>
          <CardContent>
            <div className="relative h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.applicationStatusBreakdown}
                  margin={{ top: 12, right: 12, left: -24, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="status"
                    tick={{ fill: '#64748B', fontSize: 12 }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    domain={[0, 4]}
                    tick={{ fill: '#94A3B8', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#F1F5F9' }}
                    contentStyle={{
                      borderRadius: '0.75rem',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                      boxShadow: '0 4px 16px -4px rgba(15, 23, 42, 0.08)',
                    }}
                  />
                  <Bar dataKey="count" name="Applications" fill="#4F46E5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>

              {!hasApplications && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="rounded-xl border border-dashed border-navy-300 bg-white/95 px-5 py-3 text-center shadow-xs">
                    <p className="text-sm font-medium text-navy-800">No applications yet</p>
                    <p className="mt-0.5 text-xs text-navy-500">
                      Counts will chart automatically once application tracking launches.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Job Match Summary</CardTitle>
            <CardDescription>Skill compatibility across analyzed opportunities.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center justify-center py-6 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-dashed border-navy-200 bg-navy-50 text-navy-400">
              <Sparkles className="h-6 w-6" />
            </div>
            <p className="mt-4 text-sm font-semibold text-navy-900">
              {data.jobMatchSummary.averageScore === null
                ? 'No match scores yet'
                : `${data.jobMatchSummary.averageScore}% average match`}
            </p>
            <p className="mt-1 max-w-[230px] text-xs leading-relaxed text-navy-500">
              AI job matching has not run yet. Complete your profile to prepare for match scoring.
            </p>
            <div className="mt-6 grid w-full grid-cols-3 gap-2 text-center">
              {[
                { label: 'High', value: data.jobMatchSummary.highMatches },
                { label: 'Medium', value: data.jobMatchSummary.mediumMatches },
                { label: 'Low', value: data.jobMatchSummary.lowMatches },
              ].map((tier) => (
                <div
                  key={tier.label}
                  className="rounded-lg border border-navy-100 bg-navy-50/70 px-2 py-2.5"
                >
                  <p className="text-base font-bold text-navy-900">{tier.value}</p>
                  <p className="text-[11px] text-navy-500">{tier.label}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Grid: Recent Activity + Notifications */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div className="space-y-1">
              <CardTitle>Recent Job Activity</CardTitle>
              <CardDescription>Latest discoveries, matches, and submissions.</CardDescription>
            </div>
            <Badge variant="secondary">Empty</Badge>
          </CardHeader>
          <CardContent>
            {data.recentActivity.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-navy-200 bg-navy-50/40 px-6 py-10 text-center">
                <Briefcase className="mb-3 h-6 w-6 text-navy-400" />
                <p className="text-sm font-medium text-navy-800">No job activity recorded</p>
                <p className="mt-1 max-w-xs text-xs text-navy-500">
                  Once job discovery and application tracking are enabled, your timeline will appear
                  here.
                </p>
              </div>
            ) : (
              <ul className="space-y-3">
                {data.recentActivity.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-lg border border-navy-100 p-3 text-sm text-navy-700"
                  >
                    <p className="font-medium text-navy-900">{item.title}</p>
                    <p className="text-xs text-navy-500">{item.description}</p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div className="space-y-1">
              <CardTitle>Recent Notifications</CardTitle>
              <CardDescription>
                Workspace alerts ({data.unreadNotificationsCount} unread).
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/dashboard/notifications">View all</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {data.recentNotifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-navy-200 bg-navy-50/40 px-6 py-10 text-center">
                <Bell className="mb-3 h-6 w-6 text-navy-400" />
                <p className="text-sm font-medium text-navy-800">You&apos;re all caught up</p>
                <p className="mt-1 max-w-xs text-xs text-navy-500">
                  Manage how you&apos;d like to receive future job match and application alerts in
                  Settings.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-navy-100">
                {data.recentNotifications.map((notification) => (
                  <li key={notification.id} className="flex items-start justify-between gap-3 py-3">
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium text-navy-900">{notification.title}</p>
                      <p className="text-xs text-navy-500">{notification.message}</p>
                    </div>
                    <span className="shrink-0 text-[11px] text-navy-400">
                      {formatRelativeDate(notification.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
