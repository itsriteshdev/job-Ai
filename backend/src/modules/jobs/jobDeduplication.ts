const TRACKING_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'ref',
  'ref_src',
  'trk',
  'trkinfo',
  'fbclid',
  'gclid',
  'source',
  'src',
  'gh_src',
];

export function normalizeTextKey(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .toLowerCase()
    .trim()
    .replace(/[^\w\s]+/g, ' ')
    .replace(/\s+/g, ' ');
}

export function canonicalizeJobUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const url = new URL(rawUrl.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null;
    }

    url.hash = '';
    url.hostname = url.hostname.toLowerCase();

    for (const param of TRACKING_PARAMS) {
      url.searchParams.delete(param);
    }

    // Sort remaining params for stable deduplication keys
    const sorted = Array.from(url.searchParams.entries()).sort(([a], [b]) => a.localeCompare(b));
    url.search = '';
    for (const [k, v] of sorted) {
      url.searchParams.append(k, v);
    }

    const pathname = url.pathname.replace(/\/+$/, '') || '';
    return `${url.protocol}//${url.hostname}${url.port ? `:${url.port}` : ''}${pathname}${url.search}`;
  } catch {
    return null;
  }
}

export function locationsCompatibleForDuplicate(
  locA: string | null | undefined,
  locB: string | null | undefined
): boolean {
  const normA = normalizeTextKey(locA);
  const normB = normalizeTextKey(locB);
  if (!normA && !normB) return true;
  if (!normA || !normB) return false;
  return normA === normB;
}

/**
 * Precise duplicate check that avoids falsely merging two distinct roles
 * merely because their job titles are similar.
 */
export function isDuplicateCandidate(
  incoming: {
    sourceName: string;
    sourceJobId: string | null;
    canonicalUrl: string | null;
    normalizedCompany: string;
    normalizedTitle: string;
    location: string | null;
  },
  existing: {
    sourceName: string;
    sourceJobId: string | null;
    canonicalUrl: string | null;
    normalizedCompany: string;
    normalizedTitle: string;
    location: string | null;
  }
): boolean {
  // 1. Exact source identifier match
  if (
    incoming.sourceJobId &&
    existing.sourceJobId &&
    incoming.sourceName === existing.sourceName &&
    incoming.sourceJobId === existing.sourceJobId
  ) {
    return true;
  }

  // 2. Exact canonical URL match
  if (incoming.canonicalUrl && existing.canonicalUrl && incoming.canonicalUrl === existing.canonicalUrl) {
    return true;
  }

  // 3. Exact normalized company + title + compatible location when source IDs do not conflict
  const hasConflictingSourceIds =
    Boolean(incoming.sourceJobId) &&
    Boolean(existing.sourceJobId) &&
    incoming.sourceJobId !== existing.sourceJobId;

  if (
    !hasConflictingSourceIds &&
    incoming.normalizedCompany &&
    incoming.normalizedCompany === existing.normalizedCompany &&
    incoming.normalizedTitle &&
    incoming.normalizedTitle === existing.normalizedTitle &&
    locationsCompatibleForDuplicate(incoming.location, existing.location)
  ) {
    return true;
  }

  return false;
}
