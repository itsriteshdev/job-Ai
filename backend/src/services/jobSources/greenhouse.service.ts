import crypto from 'node:crypto';
import type { RemoteType } from '@prisma/client';
import { getEnv } from '../../config/env';
import { ApiError } from '../../utils/apiError';
import { sharedLangSmithTracer } from '../ai/langsmith.service';

const GREENHOUSE_HOST = 'https://boards-api.greenhouse.io';
const BOARD_TOKEN_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,118}[a-z0-9])?$/i;

export interface ParsedGreenhouseJob {
  provider: 'GREENHOUSE';
  externalJobId: string;
  boardToken: string;
  companyName: string;
  title: string;
  location: string | null;
  remoteType: RemoteType;
  department: string | null;
  office: string | null;
  description: string;
  applicationUrl: string | null;
  externalUpdatedAt: Date | null;
  contentHash: string;
}

export interface GreenhouseFetchOptions {
  companyName?: string;
  maxJobs?: number;
  maxRetries?: number;
  timeoutMs?: number;
  userId?: string;
  tenantId?: string;
}

export interface GreenhouseBoardTestResult {
  valid: boolean;
  boardToken: string;
  jobCount: number;
  sampleTitle: string | null;
  error: string | null;
}

export function validateGreenhouseBoardToken(raw: string): string {
  const token = raw.trim().toLowerCase();
  if (!BOARD_TOKEN_REGEX.test(token)) {
    throw ApiError.badRequest(
      'Invalid Greenhouse board token. Use lowercase letters, numbers, and hyphens only (e.g., "airbnb" or "stripe").',
      undefined,
      'INVALID_BOARD_TOKEN'
    );
  }
  return token;
}

/**
 * Strictly constructs an official Greenhouse public Boards API URL.
 * Enforces SSRF protection: ONLY `https://boards-api.greenhouse.io` is permitted.
 */
export function buildGreenhouseBoardUrl(boardToken: string): string {
  const token = validateGreenhouseBoardToken(boardToken);
  const url = new URL(`${GREENHOUSE_HOST}/v1/boards/${encodeURIComponent(token)}/jobs`);
  url.searchParams.set('content', 'true');
  if (url.origin !== GREENHOUSE_HOST) {
    throw ApiError.badRequest('Disallowed external job board host.', undefined, 'SSRF_BLOCKED');
  }
  return url.toString();
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)));
}

export function cleanGreenhouseHtml(rawContent: string | null | undefined): string {
  if (!rawContent) return '';
  const decoded = decodeHtmlEntities(rawContent);
  return decoded
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<(?:br|\/p|\/div|\/li|\/h[1-6])\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
}

export function computeJobContentHash(fields: {
  title: string;
  location: string | null;
  department: string | null;
  office: string | null;
  description: string;
  applicationUrl: string | null;
}): string {
  const normalized = JSON.stringify({
    t: fields.title.trim(),
    l: fields.location?.trim() ?? '',
    d: fields.department?.trim() ?? '',
    o: fields.office?.trim() ?? '',
    desc: fields.description.trim(),
    u: fields.applicationUrl?.trim() ?? '',
  });
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

function formatCompanyFromToken(token: string): string {
  return token
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type FetchImpl = typeof fetch;

export class GreenhouseService {
  constructor(private readonly fetchImpl: FetchImpl = fetch) {}

  private async fetchWithRetry(
    url: string,
    timeoutMs: number,
    maxRetries: number
  ): Promise<Response> {
    let attempt = 0;
    while (attempt <= maxRetries) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await this.fetchImpl(url, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'User-Agent': 'JobPilotAI/1.0 (+Greenhouse-Public-Board-Integration)',
          },
          signal: controller.signal,
        });
        clearTimeout(timer);

        // Do NOT retry client errors like 404 (invalid board token)
        if (res.status >= 400 && res.status < 500 && res.status !== 429) {
          return res;
        }
        if (res.ok) {
          return res;
        }
        if (attempt >= maxRetries) {
          return res;
        }
      } catch (err: any) {
        clearTimeout(timer);
        if (attempt >= maxRetries) {
          if (err?.name === 'AbortError') {
            throw new ApiError(
              504,
              'GREENHOUSE_TIMEOUT',
              'Greenhouse API request timed out. Please try again.'
            );
          }
          throw new ApiError(
            502,
            'GREENHOUSE_NETWORK_ERROR',
            'Unable to reach Greenhouse Job Board API.'
          );
        }
      }
      attempt += 1;
      await sleep(250 * attempt);
    }

    throw new ApiError(502, 'GREENHOUSE_FETCH_FAILED', 'Greenhouse fetch retries exhausted.');
  }

  async fetchBoardJobs(
    rawBoardToken: string,
    options?: GreenhouseFetchOptions
  ): Promise<ParsedGreenhouseJob[]> {
    const env = getEnv();
    const boardToken = validateGreenhouseBoardToken(rawBoardToken);
    const url = buildGreenhouseBoardUrl(boardToken);
    const timeoutMs = options?.timeoutMs ?? env.GREENHOUSE_API_TIMEOUT_MS;
    const maxRetries = options?.maxRetries ?? 2;
    const maxJobs = options?.maxJobs ?? env.GREENHOUSE_SYNC_MAX_JOBS_PER_BOARD;
    const companyName = options?.companyName?.trim() || formatCompanyFromToken(boardToken);
    const startedAt = Date.now();

    try {
      const res = await this.fetchWithRetry(url, timeoutMs, maxRetries);
      if (res.status === 404) {
        throw ApiError.notFound(
          `Greenhouse board "${boardToken}" was not found (HTTP 404). Verify the company board token.`,
          'GREENHOUSE_BOARD_NOT_FOUND'
        );
      }
      if (!res.ok) {
        throw new ApiError(
          502,
          'GREENHOUSE_API_ERROR',
          `Greenhouse API returned status ${res.status} for board "${boardToken}".`
        );
      }

      const payload = (await res.json()) as { jobs?: Array<Record<string, any>> };
      if (!payload || !Array.isArray(payload.jobs)) {
        throw new ApiError(
          502,
          'GREENHOUSE_INVALID_PAYLOAD',
          'Greenhouse API returned an unexpected response format.'
        );
      }

      const normalized: ParsedGreenhouseJob[] = [];
      for (const item of payload.jobs.slice(0, maxJobs)) {
        const rawId = item?.id;
        const title = String(item?.title ?? '').trim().slice(0, 200);
        if (rawId === undefined || rawId === null || !title) continue;

        const externalJobId = `${boardToken}:${String(rawId)}`;
        const location = item?.location?.name ? String(item.location.name).trim().slice(0, 160) : null;
        const department = Array.isArray(item?.departments) && item.departments[0]?.name
          ? String(item.departments[0].name).trim().slice(0, 160)
          : null;
        const office = Array.isArray(item?.offices) && item.offices[0]?.name
          ? String(item.offices[0].name).trim().slice(0, 160)
          : null;
        const description = cleanGreenhouseHtml(item?.content) || title;
        const applicationUrl =
          typeof item?.absolute_url === 'string' && /^https?:\/\//i.test(item.absolute_url)
            ? item.absolute_url.trim().slice(0, 1024)
            : null;
        const externalUpdatedAt =
          typeof item?.updated_at === 'string' && !Number.isNaN(new Date(item.updated_at).getTime())
            ? new Date(item.updated_at)
            : null;

        const remoteType: RemoteType = /remote/i.test(`${title} ${location ?? ''}`)
          ? 'REMOTE'
          : /hybrid/i.test(`${title} ${location ?? ''}`)
            ? 'HYBRID'
            : 'UNSPECIFIED';

        normalized.push({
          provider: 'GREENHOUSE',
          externalJobId,
          boardToken,
          companyName,
          title,
          location,
          remoteType,
          department,
          office,
          description,
          applicationUrl,
          externalUpdatedAt,
          contentHash: computeJobContentHash({
            title,
            location,
            department,
            office,
            description,
            applicationUrl,
          }),
        });
      }

      if (options?.userId && options?.tenantId) {
        await sharedLangSmithTracer.recordWorkflowTrace({
          workflowType: 'JOB_ANALYSIS',
          workflowName: 'greenhouse_board_fetch',
          workflowVersion: '8.0.0',
          provider: 'greenhouse-public-api',
          modelName: 'boards-api.greenhouse.io',
          status: 'SUCCESS',
          durationMs: Date.now() - startedAt,
          userId: options.userId,
          tenantId: options.tenantId,
          metadata: {
            boardToken,
            jobsFetched: normalized.length,
          },
        });
      }

      return normalized;
    } catch (err: any) {
      if (options?.userId && options?.tenantId) {
        await sharedLangSmithTracer.recordWorkflowTrace({
          workflowType: 'JOB_ANALYSIS',
          workflowName: 'greenhouse_board_fetch',
          workflowVersion: '8.0.0',
          provider: 'greenhouse-public-api',
          modelName: 'boards-api.greenhouse.io',
          status: 'FAILED',
          durationMs: Date.now() - startedAt,
          errorCategory: err?.code ?? 'GREENHOUSE_FETCH_FAILED',
          errorMessage: err?.message ?? 'Failed to fetch Greenhouse jobs.',
          userId: options.userId,
          tenantId: options.tenantId,
          metadata: { boardToken },
        });
      }
      throw err;
    }
  }

  async testBoardToken(rawBoardToken: string): Promise<GreenhouseBoardTestResult> {
    let boardToken: string;
    try {
      boardToken = validateGreenhouseBoardToken(rawBoardToken);
    } catch (err: any) {
      return {
        valid: false,
        boardToken: rawBoardToken.trim(),
        jobCount: 0,
        sampleTitle: null,
        error: err?.message ?? 'Invalid board token format.',
      };
    }

    try {
      const jobs = await this.fetchBoardJobs(boardToken, { maxJobs: 5, maxRetries: 1 });
      return {
        valid: true,
        boardToken,
        jobCount: jobs.length,
        sampleTitle: jobs[0]?.title ?? null,
        error: null,
      };
    } catch (err: any) {
      return {
        valid: false,
        boardToken,
        jobCount: 0,
        sampleTitle: null,
        error: err?.message ?? 'Failed to validate Greenhouse board token.',
      };
    }
  }
}
