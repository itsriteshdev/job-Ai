import dns from 'node:dns/promises';
import net from 'node:net';
import { getEnv } from '../../config/env';
import { canonicalizeJobUrl } from '../../modules/jobs/jobDeduplication';
import type { EmploymentType, RemoteType } from '@prisma/client';

export interface UrlSubmissionResult {
  parsed: boolean;
  requiresManualEntry: boolean;
  canonicalUrl: string;
  reason?: string;
  extracted?: {
    title?: string | null;
    companyName?: string | null;
    description?: string | null;
    location?: string | null;
    remoteType?: RemoteType;
    employmentType?: EmploymentType | null;
    salaryMin?: number | null;
    salaryMax?: number | null;
    salaryCurrency?: string | null;
    jobUrl: string;
    postedAt?: Date | null;
    sourceName: string;
  };
}

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 0) return true;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
  }
  return false;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format.');
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('Only http and https job URLs are allowed.');
  }

  const host = url.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('Local or internal addresses are not allowed.');
  }

  if (net.isIP(host)) {
    if (isPrivateIp(host)) {
      throw new Error('Private IP addresses are not allowed.');
    }
    return url;
  }

  try {
    const resolved = await dns.lookup(host);
    if (isPrivateIp(resolved.address)) {
      throw new Error('URL resolves to a private network address.');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('private')) {
      throw err;
    }
    // Allow DNS lookup failure to be handled cleanly by fetch fallback
  }

  return url;
}

function stripHtml(input: string): string {
  return input
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMetaContent(html: string, nameOrProp: string): string | null {
  const escaped = nameOrProp.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(
    `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
    'i'
  );
  const altPattern = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`,
    'i'
  );
  const match = html.match(pattern) ?? html.match(altPattern);
  return match?.[1] ? stripHtml(match[1]) : null;
}

function extractJsonLdJobPosting(html: string): Record<string, any> | null {
  const regex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim());
      const candidates = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.['@graph'])
          ? parsed['@graph']
          : [parsed];

      for (const node of candidates) {
        const type = node?.['@type'];
        if (type === 'JobPosting' || (Array.isArray(type) && type.includes('JobPosting'))) {
          return node;
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return null;
}

function inferSourceLabel(hostname: string): string {
  const h = hostname.toLowerCase();
  if (h.includes('linkedin.com')) return 'linkedin_user_url';
  if (h.includes('naukri.com')) return 'naukri_user_url';
  if (h.includes('unstop.com')) return 'unstop_user_url';
  if (h.includes('greenhouse.io')) return 'greenhouse_user_url';
  if (h.includes('lever.co')) return 'lever_user_url';
  return 'user_url';
}

function mapEmploymentType(raw?: unknown): EmploymentType | null {
  if (typeof raw !== 'string') return null;
  const upper = raw.toUpperCase();
  if (upper.includes('INTERN')) return 'INTERNSHIP';
  if (upper.includes('PART')) return 'PART_TIME';
  if (upper.includes('CONTRACT')) return 'CONTRACT';
  if (upper.includes('FREE')) return 'FREELANCE';
  if (upper.includes('FULL')) return 'FULL_TIME';
  return null;
}

/**
 * Permitted, non-evasive metadata reader for user-submitted job URLs.
 * - Enforces SSRF protection.
 * - Never bypasses 401/403/429, login walls, or CAPTCHAs.
 * - Never invents missing fields.
 */
export async function inspectSubmittedJobUrl(rawUrl: string): Promise<UrlSubmissionResult> {
  const safeUrl = await assertSafePublicUrl(rawUrl);
  const canonicalUrl = canonicalizeJobUrl(safeUrl.toString()) ?? safeUrl.toString();
  const sourceName = inferSourceLabel(safeUrl.hostname);

  const restrictedHosts = ['linkedin.com', 'naukri.com', 'indeed.com'];
  if (restrictedHosts.some((d) => safeUrl.hostname.toLowerCase().includes(d))) {
    return {
      parsed: false,
      requiresManualEntry: true,
      canonicalUrl,
      reason: `${safeUrl.hostname} restricts automated access. JobPilot AI never bypasses login walls or anti-bot protections — please paste the job details manually using the pre-filled URL.`,
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), getEnv().URL_FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(safeUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'User-Agent': 'JobPilotAI/1.0 (+authorized-user-url-submission)',
      },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (res.status === 401 || res.status === 403 || res.status === 429) {
      return {
        parsed: false,
        requiresManualEntry: true,
        canonicalUrl,
        reason: `The site returned HTTP ${res.status} (access restricted). Please enter the job details manually.`,
      };
    }

    if (!res.ok) {
      return {
        parsed: false,
        requiresManualEntry: true,
        canonicalUrl,
        reason: `Unable to read public metadata (HTTP ${res.status}). You can enter the job details manually below.`,
      };
    }

    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('text/html')) {
      return {
        parsed: false,
        requiresManualEntry: true,
        canonicalUrl,
        reason: 'This URL did not return readable HTML job metadata. Please enter details manually.',
      };
    }

    const html = (await res.text()).slice(0, 350000);
    if (/captcha|cf-browser-verification|verify you are human/i.test(html)) {
      return {
        parsed: false,
        requiresManualEntry: true,
        canonicalUrl,
        reason:
          'This page is protected by a bot/CAPTCHA check. JobPilot AI does not bypass protections — please enter the job details manually.',
      };
    }

    const jobPosting = extractJsonLdJobPosting(html);
    if (jobPosting) {
      const address = jobPosting.jobLocation?.address ?? jobPosting.jobLocation?.[0]?.address;
      const locParts = [address?.addressLocality, address?.addressRegion, address?.addressCountry]
        .filter((x) => typeof x === 'string' && x.trim().length > 0);
      const location = locParts.length > 0 ? locParts.join(', ') : null;

      const salaryVal = jobPosting.baseSalary?.value;
      const salaryMin =
        typeof salaryVal?.minValue === 'number' ? Math.round(salaryVal.minValue) : null;
      const salaryMax =
        typeof salaryVal?.maxValue === 'number' ? Math.round(salaryVal.maxValue) : null;
      const salaryCurrency =
        typeof jobPosting.baseSalary?.currency === 'string'
          ? jobPosting.baseSalary.currency.slice(0, 10)
          : null;

      const title = typeof jobPosting.title === 'string' ? stripHtml(jobPosting.title) : null;
      const companyName =
        typeof jobPosting.hiringOrganization?.name === 'string'
          ? stripHtml(jobPosting.hiringOrganization.name)
          : null;
      const description =
        typeof jobPosting.description === 'string'
          ? stripHtml(jobPosting.description).slice(0, 8000)
          : null;

      const remoteType: RemoteType =
        jobPosting.jobLocationType === 'TELECOMMUTE' ? 'REMOTE' : 'UNSPECIFIED';

      if (title && companyName && description) {
        return {
          parsed: true,
          requiresManualEntry: false,
          canonicalUrl,
          extracted: {
            title,
            companyName,
            description,
            location,
            remoteType,
            employmentType: mapEmploymentType(jobPosting.employmentType),
            salaryMin,
            salaryMax,
            salaryCurrency,
            jobUrl: canonicalUrl,
            postedAt: jobPosting.datePosted ? new Date(jobPosting.datePosted) : null,
            sourceName,
          },
        };
      }
    }

    // Fallback to OpenGraph / standard HTML meta tags (never invent missing fields)
    const ogTitle = extractMetaContent(html, 'og:title');
    const ogDesc = extractMetaContent(html, 'og:description') ?? extractMetaContent(html, 'description');
    const ogSite = extractMetaContent(html, 'og:site_name');

    if (ogTitle || ogDesc) {
      return {
        parsed: false,
        requiresManualEntry: true,
        canonicalUrl,
        reason:
          'Limited public metadata was found. Please verify and complete any missing fields before saving.',
        extracted: {
          title: ogTitle,
          companyName: ogSite,
          description: ogDesc,
          jobUrl: canonicalUrl,
          sourceName,
        },
      };
    }

    return {
      parsed: false,
      requiresManualEntry: true,
      canonicalUrl,
      reason: 'No structured JobPosting metadata was found on this page. Please enter the job details manually.',
    };
  } catch {
    return {
      parsed: false,
      requiresManualEntry: true,
      canonicalUrl,
      reason: 'The URL could not be reached within the timeout. Please enter the job details manually.',
    };
  } finally {
    clearTimeout(timeout);
  }
}
