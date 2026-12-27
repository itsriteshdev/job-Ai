import type { PrismaClient } from '@prisma/client';
import { getEnv } from '../../config/env';
import { logger } from '../../config/logger';
import { ApiError } from '../../utils/apiError';
import { canonicalizeJobUrl, normalizeTextKey } from '../../modules/jobs/jobDeduplication';
import { GreenhouseService } from './greenhouse.service';

export interface BoardSyncSummary {
  boardId: string;
  boardToken: string;
  companyName: string;
  status: 'COMPLETED' | 'FAILED';
  jobsFound: number;
  jobsCreated: number;
  jobsUpdated: number;
  jobsDeactivated: number;
  duplicatesSkipped: number;
  errorMessage: string | null;
  logId: string;
}

export class JobSyncService {
  private readonly greenhouse: GreenhouseService;
  private schedulerTimer: NodeJS.Timeout | null = null;
  private runningSync = false;

  constructor(private readonly prisma: PrismaClient, greenhouse?: GreenhouseService) {
    this.greenhouse = greenhouse ?? new GreenhouseService();
  }

  async syncGreenhouseBoard(
    boardId: string,
    context: { tenantId: string; userId?: string }
  ): Promise<BoardSyncSummary> {
    const board = await this.prisma.greenhouseBoard.findUnique({ where: { id: boardId } });
    if (!board) {
      throw ApiError.notFound('Greenhouse board source not found.', 'GREENHOUSE_BOARD_NOT_FOUND');
    }

    const log = await this.prisma.jobIngestionLog.create({
      data: {
        tenantId: context.tenantId,
        sourceName: `greenhouse:${board.boardToken}`,
        status: 'RUNNING',
      },
    });

    const now = new Date();
    let jobsFound = 0;
    let jobsCreated = 0;
    let jobsUpdated = 0;
    let jobsDeactivated = 0;
    let duplicatesSkipped = 0;

    try {
      const fetched = await this.greenhouse.fetchBoardJobs(board.boardToken, {
        companyName: board.companyName,
        userId: context.userId,
        tenantId: context.tenantId,
      });
      jobsFound = fetched.length;

      await this.prisma.greenhouseBoard.update({
        where: { id: board.id },
        data: { lastFetchedAt: now },
      });

      const seenExternalIds = new Set<string>();

      for (const item of fetched) {
        seenExternalIds.add(item.externalJobId);

        const existingMeta = await this.prisma.externalJobMetadata.findUnique({
          where: {
            provider_externalJobId: {
              provider: 'GREENHOUSE',
              externalJobId: item.externalJobId,
            },
          },
          include: { job: true },
        });

        if (existingMeta) {
          const changed =
            existingMeta.contentHash !== item.contentHash ||
            existingMeta.job.status !== 'ACTIVE' ||
            existingMeta.job.title !== item.title ||
            existingMeta.job.location !== item.location;

          if (changed) {
            await this.prisma.job.update({
              where: { id: existingMeta.jobId },
              data: {
                title: item.title,
                companyName: item.companyName,
                description: item.description,
                location: item.location,
                remoteType: item.remoteType,
                jobUrl: item.applicationUrl,
                canonicalUrl: canonicalizeJobUrl(item.applicationUrl),
                normalizedCompany: normalizeTextKey(item.companyName).slice(0, 160),
                normalizedTitle: normalizeTextKey(item.title).slice(0, 200),
                postedAt: item.externalUpdatedAt,
                isGlobal: true,
                status: 'ACTIVE',
              },
            });

            await this.prisma.externalJobMetadata.update({
              where: { id: existingMeta.id },
              data: {
                companyName: item.companyName,
                department: item.department,
                office: item.office,
                applicationUrl: item.applicationUrl,
                externalUpdatedAt: item.externalUpdatedAt,
                contentHash: item.contentHash,
                lastSyncedAt: now,
              },
            });
            jobsUpdated += 1;
          } else {
            await this.prisma.externalJobMetadata.update({
              where: { id: existingMeta.id },
              data: { lastSyncedAt: now },
            });
            duplicatesSkipped += 1;
          }
          continue;
        }

        // Create new globally shared Job + ExternalJobMetadata atomically
        const createdJob = await this.prisma.job.create({
          data: {
            tenantId: context.tenantId,
            submittedByUserId: context.userId ?? null,
            title: item.title,
            companyName: item.companyName,
            description: item.description,
            location: item.location,
            remoteType: item.remoteType,
            jobUrl: item.applicationUrl,
            canonicalUrl: canonicalizeJobUrl(item.applicationUrl),
            normalizedCompany: normalizeTextKey(item.companyName).slice(0, 160),
            normalizedTitle: normalizeTextKey(item.title).slice(0, 200),
            sourceName: 'greenhouse_api',
            sourceJobId: item.externalJobId,
            postedAt: item.externalUpdatedAt,
            status: 'ACTIVE',
            isGlobal: true,
          },
        });

        await this.prisma.externalJobMetadata.create({
          data: {
            jobId: createdJob.id,
            provider: 'GREENHOUSE',
            externalJobId: item.externalJobId,
            boardToken: item.boardToken,
            companyName: item.companyName,
            department: item.department,
            office: item.office,
            applicationUrl: item.applicationUrl,
            externalUpdatedAt: item.externalUpdatedAt,
            contentHash: item.contentHash,
            lastSyncedAt: now,
          },
        });
        jobsCreated += 1;
      }

      // SAFETY RULE: Deactivate missing jobs ONLY after a COMPLETE successful API fetch!
      // NEVER deactivate jobs on a failed API request.
      const boardMetas = await this.prisma.externalJobMetadata.findMany({
        where: { provider: 'GREENHOUSE', boardToken: board.boardToken },
        include: { job: { select: { id: true, status: true } } },
      });

      for (const meta of boardMetas) {
        if (!seenExternalIds.has(meta.externalJobId) && meta.job?.status === 'ACTIVE') {
          await this.prisma.job.update({
            where: { id: meta.jobId },
            data: { status: 'EXPIRED' },
          });
          jobsDeactivated += 1;
        }
      }

      await this.prisma.greenhouseBoard.update({
        where: { id: board.id },
        data: {
          lastSyncedAt: now,
          lastStatus: 'COMPLETED',
          lastError: null,
          activeJobCount: fetched.length,
        },
      });

      await this.prisma.jobIngestionLog.update({
        where: { id: log.id },
        data: {
          status: 'COMPLETED',
          jobsFound,
          jobsCreated,
          jobsUpdated,
          duplicatesSkipped,
          completedAt: new Date(),
        },
      });

      return {
        boardId: board.id,
        boardToken: board.boardToken,
        companyName: board.companyName,
        status: 'COMPLETED',
        jobsFound,
        jobsCreated,
        jobsUpdated,
        jobsDeactivated,
        duplicatesSkipped,
        errorMessage: null,
        logId: log.id,
      };
    } catch (err: any) {
      const message = err?.message ?? 'Greenhouse synchronization failed.';

      // Keep previously active jobs ACTIVE on failure!
      await this.prisma.greenhouseBoard.update({
        where: { id: board.id },
        data: {
          lastStatus: 'FAILED',
          lastError: message.slice(0, 500),
        },
      });

      await this.prisma.jobIngestionLog.update({
        where: { id: log.id },
        data: {
          status: 'FAILED',
          jobsFound,
          jobsCreated,
          jobsUpdated,
          duplicatesSkipped,
          errorMessage: message.slice(0, 500),
          completedAt: new Date(),
        },
      });

      return {
        boardId: board.id,
        boardToken: board.boardToken,
        companyName: board.companyName,
        status: 'FAILED',
        jobsFound,
        jobsCreated,
        jobsUpdated,
        jobsDeactivated: 0,
        duplicatesSkipped,
        errorMessage: message,
        logId: log.id,
      };
    }
  }

  async syncAllActiveBoards(context: { tenantId: string; userId?: string }) {
    const boards = await this.prisma.greenhouseBoard.findMany({
      where: { isActive: true },
      orderBy: { companyName: 'asc' },
    });

    const summaries: BoardSyncSummary[] = [];
    for (const board of boards) {
      const summary = await this.syncGreenhouseBoard(board.id, context);
      summaries.push(summary);
    }

    return {
      boardsSynced: summaries.length,
      succeeded: summaries.filter((s) => s.status === 'COMPLETED').length,
      failed: summaries.filter((s) => s.status === 'FAILED').length,
      summaries,
    };
  }

  startScheduler(): boolean {
    const intervalMinutes = getEnv().GREENHOUSE_SYNC_INTERVAL_MINUTES;
    if (intervalMinutes <= 0) {
      return false;
    }

    const intervalMs = intervalMinutes * 60 * 1000;
    this.schedulerTimer = setInterval(() => {
      void this.runScheduledTick();
    }, intervalMs);
    logger.info(`Greenhouse scheduled sync enabled every ${intervalMinutes} minute(s).`);
    return true;
  }

  stopScheduler(): void {
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  private async runScheduledTick(): Promise<void> {
    if (this.runningSync) return;
    this.runningSync = true;
    try {
      const primaryTenant = await this.prisma.tenant.findFirst({
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      });
      if (!primaryTenant) return;
      const result = await this.syncAllActiveBoards({ tenantId: primaryTenant.id });
      logger.info('Greenhouse scheduled sync finished', {
        boardsSynced: result.boardsSynced,
        succeeded: result.succeeded,
        failed: result.failed,
      });
    } catch {
      logger.warn('Greenhouse scheduled sync encountered an error');
    } finally {
      this.runningSync = false;
    }
  }
}
