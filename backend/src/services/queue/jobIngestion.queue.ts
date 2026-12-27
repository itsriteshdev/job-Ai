import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { getEnv } from '../../config/env';
import { logger } from '../../config/logger';

export const JOB_INGESTION_QUEUE_NAME = 'jobpilot-job-ingestion';

export interface IngestionJobPayload {
  sourceName: string;
  tenantId: string;
  requestedByUserId: string;
  logId: string;
}

export class JobIngestionQueueManager {
  private connection: IORedis | null = null;
  private queue: Queue<IngestionJobPayload> | null = null;
  private worker: Worker<IngestionJobPayload> | null = null;

  isRedisConfigured(): boolean {
    return Boolean(getEnv().REDIS_URL);
  }

  private ensureQueue(): Queue<IngestionJobPayload> | null {
    const redisUrl = getEnv().REDIS_URL;
    if (!redisUrl) return null;

    if (!this.connection) {
      this.connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });
    }
    if (!this.queue) {
      this.queue = new Queue<IngestionJobPayload>(JOB_INGESTION_QUEUE_NAME, {
        connection: this.connection,
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: 'exponential', delay: 2000 },
          removeOnComplete: 50,
          removeOnFail: 100,
        },
      });
    }
    return this.queue;
  }

  startWorker(processor: (payload: IngestionJobPayload) => Promise<void>): boolean {
    const redisUrl = getEnv().REDIS_URL;
    if (!redisUrl) {
      return false;
    }

    if (!this.connection) {
      this.connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });
    }
    if (!this.worker) {
      this.worker = new Worker<IngestionJobPayload>(
        JOB_INGESTION_QUEUE_NAME,
        async (job) => {
          await processor(job.data);
        },
        { connection: this.connection, concurrency: 2 }
      );
      this.worker.on('failed', (job, err) => {
        logger.warn('Background job ingestion failed', {
          jobId: job?.id,
          sourceName: job?.data?.sourceName,
          error: err.message,
        });
      });
    }
    return true;
  }

  async enqueue(
    payload: IngestionJobPayload,
    inlineFallback: (payload: IngestionJobPayload) => Promise<void>
  ): Promise<{ mode: 'bullmq' | 'inline_fallback'; jobId?: string }> {
    const queue = this.ensureQueue();
    if (!queue) {
      logger.info('REDIS_URL not configured; executing authorized job sync inline', {
        sourceName: payload.sourceName,
      });
      await inlineFallback(payload);
      return { mode: 'inline_fallback' };
    }

    const job = await queue.add('sync-source', payload);
    return { mode: 'bullmq', jobId: job.id };
  }

  async close(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
    await this.connection?.quit();
  }
}

export const jobIngestionQueue = new JobIngestionQueueManager();
