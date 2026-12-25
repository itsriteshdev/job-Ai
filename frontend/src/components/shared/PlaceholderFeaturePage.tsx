import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, type LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from './PageHeader';

interface PlaceholderFeaturePageProps {
  title: string;
  description: string;
  icon: LucideIcon;
  phaseLabel: string;
  emptyHeading: string;
  emptyDescription: string;
  plannedCapabilities: Array<{
    title: string;
    detail: string;
  }>;
  primaryCtaLabel?: string;
  primaryCtaTo?: string;
}

export function PlaceholderFeaturePage({
  title,
  description,
  icon: Icon,
  phaseLabel,
  emptyHeading,
  emptyDescription,
  plannedCapabilities,
  primaryCtaLabel = 'Complete your profile',
  primaryCtaTo = '/dashboard/profile',
}: PlaceholderFeaturePageProps) {
  return (
    <div className="space-y-6 animate-fade-in-up">
      <PageHeader
        title={title}
        description={description}
        badge={
          <Badge variant="default">
            <Clock className="h-3 w-3" />
            {phaseLabel}
          </Badge>
        }
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link to="/dashboard">Back to Overview</Link>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardContent className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-100 bg-indigo-50 text-indigo-600 shadow-xs">
              <Icon className="h-7 w-7" />
            </div>
            <Badge variant="secondary" className="mb-3">
              Foundation Ready · Module Scheduled
            </Badge>
            <h2 className="text-xl font-semibold tracking-tight text-navy-900">
              {emptyHeading}
            </h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-navy-500">
              {emptyDescription}
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Button asChild>
                <Link to={primaryCtaTo}>
                  {primaryCtaLabel}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link to="/dashboard/settings">Workspace Settings</Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Planned Capabilities</CardTitle>
            <CardDescription>
              Architecture is scoped so this module plugs in without restructuring.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {plannedCapabilities.map((item) => (
              <div
                key={item.title}
                className="flex items-start gap-3 rounded-lg border border-navy-100 bg-navy-50/50 p-3.5"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-navy-900">{item.title}</p>
                  <p className="text-xs leading-relaxed text-navy-500">{item.detail}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
