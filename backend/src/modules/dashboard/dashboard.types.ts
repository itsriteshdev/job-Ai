import type { NotificationType, TenantRole } from '@prisma/client';

export interface DashboardOverviewDTO {
  greeting: string;
  user: {
    id: string;
    name: string;
    email: string;
  };
  workspace: {
    id: string;
    name: string;
    slug: string;
    role: TenantRole;
    memberCount: number;
  };
  stats: {
    jobsDiscovered: number;
    matchedJobs: number;
    resumesGenerated: number;
    applicationsSubmitted: number;
  };
  applicationStatusBreakdown: Array<{
    status: string;
    count: number;
  }>;
  jobMatchSummary: {
    averageScore: number | null;
    highMatches: number;
    mediumMatches: number;
    lowMatches: number;
  };
  recentActivity: Array<{
    id: string;
    title: string;
    description: string;
    timestamp: string;
  }>;
  recentNotifications: Array<{
    id: string;
    title: string;
    message: string;
    type: NotificationType;
    readAt: Date | null;
    createdAt: Date;
  }>;
  unreadNotificationsCount: number;
  profileCompletion: {
    percentage: number;
    completedCount: number;
    totalCount: number;
  };
  dataPhase: {
    phase: number;
    hasJobData: boolean;
    note: string;
  };
}
