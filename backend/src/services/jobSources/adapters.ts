import type { JobSourceStatus, JobSourceType, RemoteType } from '@prisma/client';
import { getEnv } from '../../config/env';
import { canonicalizeJobUrl, normalizeTextKey } from '../../modules/jobs/jobDeduplication';
import type {
  JobSourceAdapter,
  NormalizedJobInput,
  RawExternalJob,
  SourceStatusSummary,
} from './types';

function defaultNormalize(sourceName: string, raw: RawExternalJob): NormalizedJobInput {
  const canonicalUrl = canonicalizeJobUrl(raw.jobUrl ?? null);
  return {
    title: raw.title.trim().slice(0, 200),
    companyName: raw.companyName.trim().slice(0, 160),
    companyWebsite: raw.companyWebsite ?? null,
    companyLogoUrl: raw.companyLogoUrl ?? null,
    description: raw.description.trim(),
    location: raw.location?.trim() || null,
    remoteType: raw.remoteType ?? 'UNSPECIFIED',
    employmentType: raw.employmentType ?? null,
    experienceMin: raw.experienceMin ?? null,
    experienceMax: raw.experienceMax ?? null,
    salaryMin: raw.salaryMin ?? null,
    salaryMax: raw.salaryMax ?? null,
    salaryCurrency: raw.salaryCurrency ?? null,
    requiredSkills: raw.requiredSkills ?? [],
    jobUrl: raw.jobUrl?.trim() || null,
    canonicalUrl,
    normalizedCompany: normalizeTextKey(raw.companyName).slice(0, 160),
    normalizedTitle: normalizeTextKey(raw.title).slice(0, 200),
    sourceName,
    sourceJobId: raw.sourceJobId?.trim() || null,
    postedAt: raw.postedAt ?? null,
    expiresAt: raw.expiresAt ?? null,
  };
}

/**
 * Authorized Official API Adapter: Adzuna Job Search API.
 * Honestly reports NOT_CONFIGURED when ADZUNA_APP_ID / ADZUNA_APP_KEY are absent.
 */
export class AdzunaApiAdapter implements JobSourceAdapter {
  readonly sourceName = 'adzuna_api';
  readonly displayName = 'Adzuna Official API';
  readonly sourceType: JobSourceType = 'AUTHORIZED_API';
  readonly description = 'Official Adzuna REST API integration for authorized job listings.';
  readonly complianceNote = 'Uses official API credentials only. No scraping.';

  async validateConnection() {
    const env = getEnv();
    if (!env.ADZUNA_APP_ID || !env.ADZUNA_APP_KEY) {
      return {
        connected: false,
        message: 'Not configured. Set ADZUNA_APP_ID and ADZUNA_APP_KEY in backend/.env to enable.',
      };
    }
    return { connected: true, message: 'Adzuna API credentials configured.' };
  }

  async fetchJobs(params?: { limit?: number }): Promise<RawExternalJob[]> {
    const env = getEnv();
    if (!env.ADZUNA_APP_ID || !env.ADZUNA_APP_KEY) {
      throw new Error('Adzuna API credentials are not configured.');
    }

    const limit = Math.min(Math.max(params?.limit ?? 20, 1), 50);
    const country = encodeURIComponent(env.ADZUNA_COUNTRY || 'us');
    const url = `https://api.adzuna.com/v1/api/jobs/${country}/search/1?app_id=${encodeURIComponent(
      env.ADZUNA_APP_ID
    )}&app_key=${encodeURIComponent(env.ADZUNA_APP_KEY)}&results_per_page=${limit}&content-type=application/json`;

    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) {
      throw new Error(`Adzuna API returned status ${res.status}`);
    }

    const data = (await res.json()) as { results?: Array<Record<string, any>> };
    return (data.results ?? []).map((item) => ({
      sourceJobId: item.id ? String(item.id) : null,
      title: String(item.title ?? '').trim(),
      companyName: String(item.company?.display_name ?? 'Unknown Company').trim(),
      description: String(item.description ?? '').trim(),
      location: item.location?.display_name ? String(item.location.display_name) : null,
      remoteType: /remote/i.test(`${item.title ?? ''} ${item.description ?? ''}`)
        ? ('REMOTE' as RemoteType)
        : ('UNSPECIFIED' as RemoteType),
      employmentType: item.contract_time === 'part_time' ? 'PART_TIME' : item.contract_time === 'full_time' ? 'FULL_TIME' : null,
      salaryMin: typeof item.salary_min === 'number' ? Math.round(item.salary_min) : null,
      salaryMax: typeof item.salary_max === 'number' ? Math.round(item.salary_max) : null,
      salaryCurrency: country === 'gb' ? 'GBP' : country === 'in' ? 'INR' : 'USD',
      jobUrl: item.redirect_url ? String(item.redirect_url) : null,
      postedAt: item.created ? new Date(item.created) : null,
    }));
  }

  normalizeJob(raw: RawExternalJob): NormalizedJobInput {
    return defaultNormalize(this.sourceName, raw);
  }

  async getSourceStatus(): Promise<SourceStatusSummary> {
    const conn = await this.validateConnection();
    return {
      name: this.sourceName,
      displayName: this.displayName,
      sourceType: this.sourceType,
      status: conn.connected ? 'ACTIVE' : 'NOT_CONFIGURED',
      connected: conn.connected,
      message: conn.message,
      complianceNote: this.complianceNote,
    };
  }
}

/**
 * Official Public JSON Job Board API: Greenhouse Boards API.
 * Strictly requires explicitly configured board tokens via GREENHOUSE_BOARD_TOKENS.
 */
export class GreenhouseBoardAdapter implements JobSourceAdapter {
  readonly sourceName = 'greenhouse_api';
  readonly displayName = 'Greenhouse Public Boards';
  readonly sourceType: JobSourceType = 'AUTHORIZED_API';
  readonly description = 'Fetches public JSON listings from configured company Greenhouse boards.';
  readonly complianceNote = 'Uses official Greenhouse public boards API only.';

  private getTokens(): string[] {
    const raw = getEnv().GREENHOUSE_BOARD_TOKENS ?? '';
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^[a-z0-9-]+$/i.test(s));
  }

  async validateConnection() {
    const tokens = this.getTokens();
    if (tokens.length === 0) {
      return {
        connected: false,
        message: 'Not configured. Set GREENHOUSE_BOARD_TOKENS (comma-separated slugs) in backend/.env.',
      };
    }
    return { connected: true, message: `${tokens.length} Greenhouse board(s) configured.` };
  }

  async fetchJobs(params?: { limit?: number }): Promise<RawExternalJob[]> {
    const tokens = this.getTokens();
    if (tokens.length === 0) {
      throw new Error('No Greenhouse board tokens configured.');
    }

    const limit = params?.limit ?? 25;
    const collected: RawExternalJob[] = [];

    for (const token of tokens) {
      const res = await fetch(
        `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}/jobs?content=true`,
        { headers: { Accept: 'application/json' } }
      );
      if (!res.ok) continue;

      const body = (await res.json()) as { jobs?: Array<Record<string, any>> };
      for (const job of (body.jobs ?? []).slice(0, limit)) {
        const plainDesc = String(job.content ?? '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        collected.push({
          sourceJobId: `${token}:${job.id}`,
          title: String(job.title ?? '').trim(),
          companyName: token.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
          description: plainDesc || String(job.title ?? ''),
          location: job.location?.name ? String(job.location.name) : null,
          remoteType: /remote/i.test(String(job.location?.name ?? '')) ? 'REMOTE' : 'UNSPECIFIED',
          jobUrl: job.absolute_url ? String(job.absolute_url) : null,
          postedAt: job.updated_at ? new Date(job.updated_at) : null,
        });
      }
    }

    return collected;
  }

  normalizeJob(raw: RawExternalJob): NormalizedJobInput {
    return defaultNormalize(this.sourceName, raw);
  }

  async getSourceStatus(): Promise<SourceStatusSummary> {
    const conn = await this.validateConnection();
    return {
      name: this.sourceName,
      displayName: this.displayName,
      sourceType: this.sourceType,
      status: conn.connected ? 'ACTIVE' : 'NOT_CONFIGURED',
      connected: conn.connected,
      message: conn.message,
      complianceNote: this.complianceNote,
    };
  }
}

/**
 * Passive Catalog Adapter for always-active user intake and unsupported third-party boards.
 */
export class PassiveCatalogAdapter implements JobSourceAdapter {
  constructor(
    public readonly sourceName: string,
    public readonly displayName: string,
    public readonly sourceType: JobSourceType,
    private readonly status: JobSourceStatus,
    public readonly description: string,
    public readonly complianceNote: string,
    private readonly statusMessage: string
  ) {}

  async validateConnection() {
    return {
      connected: this.status === 'ACTIVE',
      message: this.statusMessage,
    };
  }

  async fetchJobs(): Promise<RawExternalJob[]> {
    throw new Error(`${this.displayName} does not support automated sync: ${this.statusMessage}`);
  }

  normalizeJob(raw: RawExternalJob): NormalizedJobInput {
    return defaultNormalize(this.sourceName, raw);
  }

  async getSourceStatus(): Promise<SourceStatusSummary> {
    return {
      name: this.sourceName,
      displayName: this.displayName,
      sourceType: this.sourceType,
      status: this.status,
      connected: this.status === 'ACTIVE',
      message: this.statusMessage,
      complianceNote: this.complianceNote,
    };
  }
}
