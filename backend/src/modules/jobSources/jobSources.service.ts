import type { PrismaClient } from '@prisma/client';
import { ApiError } from '../../utils/apiError';
import { JobSourceRegistry } from '../../services/jobSources/registry';
import { jobIngestionQueue, type IngestionJobPayload } from '../../services/queue/jobIngestion.queue';
import { JobsService } from '../jobs/jobs.service';

export class JobSourcesService {
  private readonly registry: JobSourceRegistry;
  private readonly jobsService: JobsService;

  constructor(private readonly prisma: PrismaClient, registry?: JobSourceRegistry) {
    this.registry = registry ?? new JobSourceRegistry();
    this.jobsService = new JobsService(prisma);
  }

  async list() {
    await this.registry.syncCatalogRecords(this.prisma);
    const records = await this.prisma.jobSource.findMany({
      orderBy: [{ status: 'asc' }, { displayName: 'asc' }],
    });
    const statuses = await Promise.all(
      this.registry.getAllAdapters().map((a) => a.getSourceStatus())
    );
    const statusMap = new Map(statuses.map((s) => [s.name, s]));

    return records.map((record) => {
      const live = statusMap.get(record.name);
      return {
        ...record,
        connected: live?.connected ?? false,
        statusMessage: live?.message ?? '',
        canSync: record.sourceType === 'AUTHORIZED_API' && Boolean(live?.connected),
      };
    });
  }

  async getStatus(id: string) {
    await this.registry.syncCatalogRecords(this.prisma);
    const record = await this.prisma.jobSource.findUnique({ where: { id } });
    if (!record) {
      throw ApiError.notFound('Job source not found.');
    }

    const adapter = this.registry.getAdapter(record.name);
    if (!adapter) {
      return {
        id: record.id,
        name: record.name,
        displayName: record.displayName,
        sourceType: record.sourceType,
        status: record.status,
        connected: false,
        message: 'No runtime adapter registered for this source.',
        complianceNote: record.complianceNote,
        lastSyncedAt: record.lastSyncedAt,
      };
    }

    const status = await adapter.getSourceStatus();
    return {
      id: record.id,
      ...status,
      lastSyncedAt: record.lastSyncedAt,
    };
  }

  async executeIngestion(payload: IngestionJobPayload): Promise<void> {
    const adapter = this.registry.getAdapter(payload.sourceName);
    if (!adapter) {
      await this.prisma.jobIngestionLog.update({
        where: { id: payload.logId },
        data: {
          status: 'FAILED',
          errorMessage: 'Adapter not found.',
          completedAt: new Date(),
        },
      });
      return;
    }

    let jobsFound = 0;
    let jobsCreated = 0;
    let duplicatesSkipped = 0;

    try {
      const rawJobs = await adapter.fetchJobs({ limit: 25 });
      jobsFound = rawJobs.length;

      for (const raw of rawJobs) {
        if (!raw.title || !raw.companyName) continue;
        const normalized = adapter.normalizeJob(raw);
        const result = await this.jobsService.ingestNormalizedJob(
          payload.tenantId,
          normalized,
          payload.requestedByUserId
        );
        if (result.created) jobsCreated += 1;
        else if (result.duplicate) duplicatesSkipped += 1;
      }

      await this.prisma.$transaction(async (tx) => {
        await tx.jobIngestionLog.update({
          where: { id: payload.logId },
          data: {
            status: 'COMPLETED',
            jobsFound,
            jobsCreated,
            duplicatesSkipped,
            completedAt: new Date(),
          },
        });
        await tx.jobSource.update({
          where: { name: payload.sourceName },
          data: { lastSyncedAt: new Date(), status: 'ACTIVE' },
        });
      });
    } catch (err) {
      await this.prisma.jobIngestionLog.update({
        where: { id: payload.logId },
        data: {
          status: 'FAILED',
          jobsFound,
          jobsCreated,
          duplicatesSkipped,
          errorMessage: err instanceof Error ? err.message : 'Ingestion failed.',
          completedAt: new Date(),
        },
      });
    }
  }

  async triggerSync(id: string, userId: string, tenantId: string) {
    await this.registry.syncCatalogRecords(this.prisma);
    const record = await this.prisma.jobSource.findUnique({ where: { id } });
    if (!record) {
      throw ApiError.notFound('Job source not found.');
    }

    const adapter = this.registry.getAdapter(record.name);
    if (!adapter || record.sourceType !== 'AUTHORIZED_API') {
      throw ApiError.badRequest(
        `${record.displayName} does not support automated background sync. ${record.complianceNote ?? ''}`,
        undefined,
        'SOURCE_NOT_SYNCABLE'
      );
    }

    const conn = await adapter.validateConnection();
    if (!conn.connected) {
      throw ApiError.badRequest(conn.message, undefined, 'SOURCE_NOT_CONFIGURED');
    }

    const log = await this.prisma.jobIngestionLog.create({
      data: {
        tenantId,
        sourceName: record.name,
        status: 'RUNNING',
      },
    });

    const dispatch = await jobIngestionQueue.enqueue(
      {
        sourceName: record.name,
        tenantId,
        requestedByUserId: userId,
        logId: log.id,
      },
      (payload) => this.executeIngestion(payload)
    );

    const updatedLog = await this.prisma.jobIngestionLog.findUnique({ where: { id: log.id } });
    return {
      mode: dispatch.mode,
      log: updatedLog ?? log,
    };
  }

  async listLogs(tenantId: string) {
    return this.prisma.jobIngestionLog.findMany({
      where: { tenantId },
      orderBy: { startedAt: 'desc' },
      take: 30,
    });
  }
}
