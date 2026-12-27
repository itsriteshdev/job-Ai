import type { PrismaClient, TenantRole } from '@prisma/client';
import { calculateProfileCompletion } from '../profiles/profiles.service';
import type { DashboardOverviewDTO } from './dashboard.types';

export class DashboardService {
  constructor(private readonly prisma: PrismaClient) {}

  async getOverview(
    userId: string,
    tenantId: string,
    tenantRole: TenantRole
  ): Promise<DashboardOverviewDTO> {
    const [
      user,
      tenant,
      generatedResumeCount,
      jobsCount,
      matches,
      notifications,
      unreadCount,
      completion,
    ] = await Promise.all([
        this.prisma.user.findUniqueOrThrow({
          where: { id: userId },
          select: { id: true, name: true, email: true },
        }),
        this.prisma.tenant.findUniqueOrThrow({
          where: { id: tenantId },
          select: {
            id: true,
            name: true,
            slug: true,
            _count: { select: { members: true } },
          },
        }),
        this.prisma.generatedResume.count({
          where: { tenantId, userId },
        }),
        this.prisma.job.count({
          where: { tenantId, status: 'ACTIVE' },
        }),
        this.prisma.jobMatch.findMany({
          where: { tenantId, userId },
          select: { overallScore: true },
        }),
        this.prisma.notification.findMany({
          where: { tenantId, userId },
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: {
            id: true,
            title: true,
            message: true,
            type: true,
            readAt: true,
            createdAt: true,
          },
        }),
        this.prisma.notification.count({
          where: { tenantId, userId, readAt: null },
        }),
        calculateProfileCompletion(this.prisma, userId, tenantId),
      ]);

    const firstName = user.name.trim().split(/\s+/)[0] || user.name;

    const matchCount = matches.length;
    const avgScore =
      matchCount > 0
        ? Math.round((matches.reduce((s, m) => s + m.overallScore, 0) / matchCount) * 10) / 10
        : null;
    const highMatches = matches.filter((m) => m.overallScore >= 75).length;
    const mediumMatches = matches.filter((m) => m.overallScore >= 50 && m.overallScore < 75).length;
    const lowMatches = matches.filter((m) => m.overallScore < 50).length;

    return {
      greeting: `Welcome back, ${firstName}`,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
      workspace: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        role: tenantRole,
        memberCount: tenant._count.members,
      },
      stats: {
        jobsDiscovered: jobsCount,
        matchedJobs: matchCount,
        resumesGenerated: generatedResumeCount,
        applicationsSubmitted: 0,
      },
      applicationStatusBreakdown: [
        { status: 'Saved', count: 0 },
        { status: 'Applied', count: 0 },
        { status: 'Interview', count: 0 },
        { status: 'Offer', count: 0 },
        { status: 'Rejected', count: 0 },
      ],
      jobMatchSummary: {
        averageScore: avgScore,
        highMatches,
        mediumMatches,
        lowMatches,
      },
      recentActivity: [],
      recentNotifications: notifications,
      unreadNotificationsCount: unreadCount,
      profileCompletion: {
        percentage: completion.percentage,
        completedCount: completion.completedSections,
        totalCount: completion.totalSections,
      },
      dataPhase: {
        phase: 6,
        hasJobData: jobsCount > 0,
        note: 'Candidate intelligence, job discovery, AI JD analysis, skill matching, and tailored ATS resume generation are live.',
      },
    };
  }
}
