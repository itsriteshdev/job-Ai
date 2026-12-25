import { Sparkles } from 'lucide-react';
import { PlaceholderFeaturePage } from '@/components/shared/PlaceholderFeaturePage';

export function AiMatchingPage() {
  return (
    <PlaceholderFeaturePage
      title="AI Matching"
      description="Compare your verified skills and experience against discovered job requirements."
      icon={Sparkles}
      phaseLabel="Phase 2 Module"
      emptyHeading="AI skill matching is coming soon"
      emptyDescription="Actual AI workflows are intentionally excluded from Phase 1. Once connected, you will see transparent match scores and requirement gap analyses."
      plannedCapabilities={[
        {
          title: 'Job Description Breakdown',
          detail: 'Extract required skills, preferred experience, and key responsibilities.',
        },
        {
          title: 'Explainable Match Scores',
          detail: 'See why a role aligns with your profile and where gaps exist.',
        },
        {
          title: 'Priority Shortlisting',
          detail: 'Focus your application effort on high-signal opportunities first.',
        },
      ]}
    />
  );
}
