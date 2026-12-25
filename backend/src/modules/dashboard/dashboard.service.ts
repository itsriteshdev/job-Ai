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
    const [user, tenant, resumeCount, notifications, unreadCount, completion] =
      await Promise.all([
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
        this.prisma.resume.count({
          where: { tenantId, userId },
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
        jobsDiscovered: 0,
        matchedJobs: 0,
        resumesGenerated: resumeCount,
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
        averageScore: null,
        highMatches: 0,
        mediumMatches: 0,
        lowMatches: 0,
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
        phase: 2,
        hasJobData: false,
        note: 'Candidate profile intelligence, resume uploads, and Gemini AI extraction are live. Job discovery and matching arrive in Phase 3.',
      },
    };
  }
}
