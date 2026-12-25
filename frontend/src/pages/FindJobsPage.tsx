import { Search } from 'lucide-react';
import { PlaceholderFeaturePage } from '@/components/shared/PlaceholderFeaturePage';

export function FindJobsPage() {
  return (
    <PlaceholderFeaturePage
      title="Find Jobs"
      description="Discover roles from authorized job boards and company feeds scoped to your workspace."
      icon={Search}
      phaseLabel="Phase 2 Module"
      emptyHeading="Job discovery is not enabled yet"
      emptyDescription="In Phase 1, no jobs are scraped or simulated. Authorized job source connectors, saved searches, and filtering will launch in Phase 2."
      plannedCapabilities={[
        {
          title: 'Authorized Source Connectors',
          detail: 'Pull structured listings from approved partner APIs and public feeds.',
        },
        {
          title: 'Saved Search Filters',
          detail: 'Filter by role title, seniority, location, remote policy, and compensation.',
        },
        {
          title: 'Deduplication & Normalization',
          detail: 'Automatically clean duplicate listings and standardize role metadata.',
        },
      ]}
    />
  );
}
