import type { PrismaClient } from '@prisma/client';
import { AdzunaApiAdapter, GreenhouseBoardAdapter, PassiveCatalogAdapter } from './adapters';
import type { JobSourceAdapter } from './types';

export function buildJobSourceAdapters(): JobSourceAdapter[] {
  return [
    new PassiveCatalogAdapter(
      'manual',
      'Manual Job Entry',
      'MANUAL',
      'ACTIVE',
      'Add job opportunities manually with full field validation.',
      'User-provided data. Fully compliant.',
      'Always available for authenticated users.'
    ),
    new PassiveCatalogAdapter(
      'user_url',
      'User-Submitted Job URL',
      'USER_URL',
      'ACTIVE',
      'Reads permitted public JobPosting JSON-LD / OpenGraph metadata with SSRF protection.',
      'Never bypasses login walls, 403/429 blocks, or CAPTCHAs. Falls back to manual entry.',
      'Available for permitted public job URLs.'
    ),
    new AdzunaApiAdapter(),
    new GreenhouseBoardAdapter(),
    new PassiveCatalogAdapter(
      'email_alert',
      'Authorized Email Job Alerts',
      'EMAIL_ALERT',
      'NOT_CONFIGURED',
      'Inbound webhook/forwarding workflow for user-authorized job alert emails.',
      'Never asks for or stores user email or job-board passwords.',
      'Requires inbound webhook configuration in a future release.'
    ),
    new PassiveCatalogAdapter(
      'linkedin',
      'LinkedIn',
      'UNSUPPORTED',
      'UNSUPPORTED',
      'Direct automated scraping or login automation is intentionally disabled.',
      'Use Manual Entry or Submit Job URL instead. Never stores LinkedIn credentials.',
      'Unsupported for automated sync — user-submitted only.'
    ),
    new PassiveCatalogAdapter(
      'naukri',
      'Naukri',
      'UNSUPPORTED',
      'UNSUPPORTED',
      'No authorized public API credentials configured; automated scraping is disabled.',
      'Use Manual Entry or Submit Job URL instead. Never stores Naukri credentials.',
      'Unsupported for automated sync — user-submitted only.'
    ),
    new PassiveCatalogAdapter(
      'unstop',
      'Unstop',
      'UNSUPPORTED',
      'UNSUPPORTED',
      'No authorized partner API integration enabled; automated scraping is disabled.',
      'Use Manual Entry or Submit Job URL instead.',
      'Unsupported for automated sync — user-submitted only.'
    ),
  ];
}

export class JobSourceRegistry {
  private readonly adapters: Map<string, JobSourceAdapter>;

  constructor(adapters?: JobSourceAdapter[]) {
    this.adapters = new Map();
    for (const adapter of adapters ?? buildJobSourceAdapters()) {
      this.adapters.set(adapter.sourceName, adapter);
    }
  }

  getAdapter(name: string): JobSourceAdapter | undefined {
    return this.adapters.get(name);
  }

  getAllAdapters(): JobSourceAdapter[] {
    return Array.from(this.adapters.values());
  }

  async syncCatalogRecords(prisma: PrismaClient): Promise<void> {
    for (const adapter of this.getAllAdapters()) {
      const status = await adapter.getSourceStatus();
      await prisma.jobSource.upsert({
        where: { name: adapter.sourceName },
        create: {
          name: adapter.sourceName,
          displayName: adapter.displayName,
          sourceType: adapter.sourceType,
          status: status.status,
          description: adapter.description,
          complianceNote: adapter.complianceNote,
        },
        update: {
          displayName: adapter.displayName,
          sourceType: adapter.sourceType,
          status: status.status,
          description: adapter.description,
          complianceNote: adapter.complianceNote,
        },
      });
    }
  }
}
