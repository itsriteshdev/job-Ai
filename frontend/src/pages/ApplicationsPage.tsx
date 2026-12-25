import { Briefcase } from 'lucide-react';
import { PlaceholderFeaturePage } from '@/components/shared/PlaceholderFeaturePage';

export function ApplicationsPage() {
  return (
    <PlaceholderFeaturePage
      title="Applications"
      description="Track saved roles, prepared submissions, interviews, and outcomes in one pipeline."
      icon={Briefcase}
      phaseLabel="Phase 3 Module"
      emptyHeading="No applications tracked yet"
      emptyDescription="Your application tracker starts completely empty with zero fabricated records. Stage tracking, notes, and reminders will be added in Phase 3."
      plannedCapabilities={[
        {
          title: 'Structured Stage Pipeline',
          detail: 'Move opportunities across Saved, Applied, Interview, Offer, and Archived.',
        },
        {
          title: 'Tailored Resume Linking',
          detail: 'Record the exact resume version submitted to each employer.',
        },
        {
          title: 'Follow-Up Reminders',
          detail: 'Schedule timely follow-ups tied directly to your notification preferences.',
        },
      ]}
    />
  );
}
