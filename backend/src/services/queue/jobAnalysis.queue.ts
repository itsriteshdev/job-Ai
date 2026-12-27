import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { getEnv } from '../../config/env';
import { logger } from '../../config/logger';

export const JOB_ANALYSIS_QUEUE_NAME = 'job-analysis-queue';

export interface JobAnalysisQueuePayload {
  analysisId: string;
  jobId: string;
  tenantId: string;
  requestedByUserId: string;
  descriptionHash: string;
  forceReanalyze: boolean;
}

export class JobAnalysisQueueManager {
  private connection: IORedis | null = null;
  private queue: Queue<JobAnalysisQueuePayload> | null = null;
  private worker: Worker<JobAnalysisQueuePayload> | null = null;

  isRedisConfigured(): boolean {
    return Boolean(getEnv().REDIS_URL);
  }

  private ensureQueue(): Queue<JobAnalysisQueuePayload> | null {
    const redisUrl = getEnv().REDIS_URL;
    if (!redisUrl) return null;

    if (!this.connection) {
      this.connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });
    }
    if (!this.queue) {
      const maxRetries = getEnv().JOB_ANALYSIS_MAX_RETRIES;
      this.queue = new Queue<JobAnalysisQueuePayload>(JOB_ANALYSIS_QUEUE_NAME, {
        connection: this.connection,
        defaultJobOptions: {
          attempts: Math.max(1, maxRetries + 1),
          backoff: { type: 'exponential', delay: 2000 },
          removeOnComplete: 50,
          removeOnFail: 100,
        },
      });
    }
    return this.queue;
  }

  startWorker(processor: (payload: JobAnalysisQueuePayload) => Promise<void>): boolean {
    const redisUrl = getEnv().REDIS_URL;
    if (!redisUrl) return false;

    if (!this.connection) {
      this.connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });
    }
    if (!this.worker) {
      const concurrency = getEnv().JOB_ANALYSIS_CONCURRENCY;
      this.worker = new Worker<JobAnalysisQueuePayload>(
        JOB_ANALYSIS_QUEUE_NAME,
        async (job) => {
          await processor(job.data);
        },
        { connection: this.connection, concurrency }
      );
      this.worker.on('failed', (job, err) => {
        logger.warn('Background job analysis failed', {
          jobId: job?.id,
          analysisId: job?.data?.analysisId,
          error: err.message,
        });
      });
    }
    return true;
  }

  async enqueue(
    payload: JobAnalysisQueuePayload,
    inlineFallback: (payload: JobAnalysisQueuePayload) => Promise<void>
  ): Promise<{ mode: 'bullmq' | 'inline_fallback'; queueJobId?: string }> {
    const queue = this.ensureQueue();
    if (!queue) {
      logger.info('REDIS_URL not configured; executing job analysis inline', {
        analysisId: payload.analysisId,
      });
      await inlineFallback(payload);
      return { mode: 'inline_fallback' };
    }

    // Deduplicate queued jobs for the exact same (jobId, descriptionHash)
    const dedupId = `analysis-${payload.jobId}-${payload.descriptionHash.slice(0, 12)}`;
    const job = await queue.add('analyze-job-description', payload, {
      jobId: payload.forceReanalyze ? `${dedupId}-${Date.now()}` : dedupId,
    });
    return { mode: 'bullmq', queueJobId: job.id };
  }

  async close(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
    await this.connection?.quit();
  }
}

export const jobAnalysisQueue = new JobAnalysisQueueManager();
