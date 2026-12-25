import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  Briefcase,
  CheckCircle2,
  FileText,
  Layers,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { Logo } from '@/components/shared/Logo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

const steps = [
  {
    step: '01',
    title: 'Set up your career workspace',
    description:
      'Create your isolated workspace and complete your professional profile with your headline, location, and background.',
    icon: Layers,
  },
  {
    step: '02',
    title: 'Discover & analyze roles',
    description:
      'JobPilot AI will source opportunities from authorized feeds and score each role against your verified skills.',
    icon: Search,
  },
  {
    step: '03',
    title: 'Tailor & track applications',
    description:
      'Generate ATS-friendly resumes, manage outreach, and follow every application stage from one clean dashboard.',
    icon: Target,
  },
];

const features = [
  {
    title: 'Authorized Job Discovery',
    description:
      'Connects cleanly to permitted job sources without brittle scraping, keeping your pipeline reliable and compliant.',
    icon: Search,
    phase: 'Planned',
  },
  {
    title: 'AI Description Analysis',
    description:
      'Break down lengthy role descriptions into clear required skills, seniority signals, and must-have qualifications.',
    icon: Sparkles,
    phase: 'Planned',
  },
  {
    title: 'Skill Match Scoring',
    description:
      'Compare candidate competencies against job expectations with transparent gap analysis and match rationale.',
    icon: Target,
    phase: 'Planned',
  },
  {
    title: 'ATS-Friendly Resumes',
    description:
      'Generate tailored, clean resumes aligned to each target role while preserving accuracy and clean formatting.',
    icon: FileText,
    phase: 'Planned',
  },
  {
    title: 'Application Tracking',
    description:
      'Follow every saved role, submission, interview, and offer in a structured pipeline built for clarity.',
    icon: Briefcase,
    phase: 'Planned',
  },
  {
    title: 'Smart Notifications',
    description:
      'Granular email, in-app, and browser alert preferences scoped cleanly to your account and workspace.',
    icon: Bell,
    phase: 'Preferences Live',
  },
];

export function LandingPage() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="flex min-h-screen flex-col bg-white text-navy-900">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-navy-200/70 bg-white/85 backdrop-blur-md">
        <div className="container flex h-16 items-center justify-between">
          <Logo to="/" size="md" />

          <nav className="hidden items-center gap-7 text-sm font-medium text-navy-600 md:flex">
            <a href="#how-it-works" className="transition-colors hover:text-navy-900">
              How it works
            </a>
            <a href="#features" className="transition-colors hover:text-navy-900">
              Features
            </a>
            <a href="#security" className="transition-colors hover:text-navy-900">
              Security
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            {isAuthenticated ? (
              <Button asChild size="sm">
                <Link to="/dashboard">
                  Open Dashboard
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            ) : (
              <>
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/login">Sign in</Link>
                </Button>
                <Button size="sm" asChild>
                  <Link to="/register">
                    Get Started
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-navy-100 bg-gradient-to-b from-navy-50/70 via-white to-white">
          <div className="bg-grid-subtle pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" />
          <div className="container relative py-20 sm:py-28">
            <div className="mx-auto max-w-3xl text-center">
              <Badge variant="default" className="mb-6 px-3 py-1 text-xs">
                <Sparkles className="h-3.5 w-3.5" />
                Phase 1 Foundation · Multi-Tenant Career SaaS
              </Badge>

              <h1 className="text-4xl font-extrabold tracking-tight text-navy-900 sm:text-5xl lg:text-6xl">
                Your Career.{' '}
                <span className="bg-gradient-to-r from-indigo-600 to-indigo-500 bg-clip-text text-transparent">
                  Powered by AI.
                </span>
              </h1>

              <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-navy-600 sm:text-lg">
                JobPilot AI brings job discovery, role matching, ATS-friendly resume tailoring, and
                application tracking together inside one calm, secure workspace built for serious
                job seekers.
              </p>

              <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Button size="xl" asChild>
                  <Link to={isAuthenticated ? '/dashboard' : '/register'}>
                    {isAuthenticated ? 'Go to Dashboard' : 'Get Started Free'}
                    <ArrowRight className="h-4.5 w-4.5" />
                  </Link>
                </Button>
                <Button variant="outline" size="xl" asChild>
                  <a href="#how-it-works">See How It Works</a>
                </Button>
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-navy-500">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-indigo-600" />
                  Personal workspace on signup
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-indigo-600" />
                  HTTP-only refresh rotation
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-indigo-600" />
                  Strict tenant isolation
                </span>
              </div>
            </div>

            {/* Minimal UI Preview Mockup */}
            <div className="mx-auto mt-16 max-w-5xl">
              <div className="overflow-hidden rounded-2xl border border-navy-200/90 bg-white shadow-elevated">
                <div className="flex items-center justify-between border-b border-navy-100 bg-navy-50/70 px-4 py-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-navy-200" />
                    <span className="h-2.5 w-2.5 rounded-full bg-navy-200" />
                    <span className="h-2.5 w-2.5 rounded-full bg-navy-200" />
                  </div>
                  <span className="text-[11px] font-medium text-navy-400">
                    JobPilot AI Workspace · Interface Preview (Empty Initial State)
                  </span>
                  <span className="w-10" />
                </div>

                <div className="grid gap-5 p-6 sm:grid-cols-4 sm:p-7">
                  {[
                    { label: 'Jobs Discovered', value: '0', hint: 'Authorized sources' },
                    { label: 'Matched Jobs', value: '0', hint: 'AI scoring module' },
                    { label: 'Resumes Generated', value: '0', hint: 'ATS builder' },
                    { label: 'Applications', value: '0', hint: 'Status pipeline' },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-navy-200/70 bg-navy-50/40 p-4"
                    >
                      <p className="text-xs font-medium text-navy-500">{item.label}</p>
                      <p className="mt-2 text-2xl font-bold tracking-tight text-navy-900">
                        {item.value}
                      </p>
                      <p className="mt-1 text-[11px] text-navy-400">{item.hint}</p>
                    </div>
                  ))}
                </div>
                <div className="grid gap-5 px-6 pb-7 sm:grid-cols-3 sm:px-7">
                  <div className="flex h-36 flex-col items-center justify-center rounded-xl border border-dashed border-navy-200 bg-white p-4 text-center sm:col-span-2">
                    <Briefcase className="mb-2 h-5 w-5 text-indigo-500" />
                    <p className="text-sm font-medium text-navy-800">Application Pipeline Ready</p>
                    <p className="mt-1 text-xs text-navy-400">
                      Real counts and status charts populate once tracking modules launch.
                    </p>
                  </div>
                  <div className="flex h-36 flex-col justify-between rounded-xl border border-navy-200/70 bg-indigo-50/40 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-indigo-900">Profile Ready</span>
                      <ShieldCheck className="h-4 w-4 text-indigo-600" />
                    </div>
                    <p className="text-xs leading-relaxed text-indigo-800/80">
                      Account, workspace, privacy, and notification preferences are live today in
                      Phase 1.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="border-b border-navy-100 py-20 sm:py-24">
          <div className="container">
            <div className="mx-auto max-w-2xl text-center">
              <Badge variant="secondary" className="mb-3">
                How it works
              </Badge>
              <h2 className="text-3xl font-bold tracking-tight text-navy-900 sm:text-4xl">
                A focused workflow from profile to offer
              </h2>
              <p className="mt-3 text-base text-navy-500">
                Built on a modular architecture so every intelligent capability arrives cleanly
                without disrupting your workspace.
              </p>
            </div>

            <div className="mt-14 grid gap-6 md:grid-cols-3">
              {steps.map((item) => {
                const Icon = item.icon;
                return (
                  <Card
                    key={item.step}
                    className="relative border-navy-200/80 transition-shadow duration-200 hover:shadow-soft"
                  >
                    <CardContent className="p-7">
                      <div className="mb-5 flex items-center justify-between">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-100">
                          <Icon className="h-5 w-5" />
                        </div>
                        <span className="text-xs font-bold tracking-widest text-navy-300">
                          {item.step}
                        </span>
                      </div>
                      <h3 className="text-lg font-semibold text-navy-900">{item.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-navy-500">
                        {item.description}
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        {/* Features Grid */}
        <section id="features" className="bg-navy-50/50 py-20 sm:py-24">
          <div className="container">
            <div className="mx-auto max-w-2xl text-center">
              <Badge variant="secondary" className="mb-3">
                Platform capabilities
              </Badge>
              <h2 className="text-3xl font-bold tracking-tight text-navy-900 sm:text-4xl">
                Designed to grow into your full career copilot
              </h2>
              <p className="mt-3 text-base text-navy-500">
                Phase 1 delivers authentication, multi-tenant workspaces, dashboard foundations,
                profile management, and settings. AI modules follow cleanly in Phase 2+.
              </p>
            </div>

            <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((feature) => {
                const Icon = feature.icon;
                const isLive = feature.phase === 'Preferences Live';
                return (
                  <Card
                    key={feature.title}
                    className="border-navy-200/80 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-soft"
                  >
                    <CardContent className="p-6">
                      <div className="mb-4 flex items-center justify-between">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                          <Icon className="h-5 w-5" />
                        </div>
                        <Badge variant={isLive ? 'success' : 'outline'}>{feature.phase}</Badge>
                      </div>
                      <h3 className="text-base font-semibold text-navy-900">{feature.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-navy-500">
                        {feature.description}
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        {/* Security Highlight */}
        <section id="security" className="border-t border-navy-100 py-20 sm:py-24">
          <div className="container">
            <div className="grid items-center gap-10 lg:grid-cols-2">
              <div className="space-y-4">
                <Badge variant="default">
                  <Lock className="h-3.5 w-3.5" />
                  Security by architecture
                </Badge>
                <h2 className="text-3xl font-bold tracking-tight text-navy-900 sm:text-4xl">
                  Multi-tenant isolation from day one
                </h2>
                <p className="text-base leading-relaxed text-navy-600">
                  Every JobPilot AI account automatically receives an isolated workspace with
                  server-verified membership. Tokens are rotated securely using HTTP-only cookies
                  and CSRF protection.
                </p>
                <div className="pt-2">
                  <Button asChild>
                    <Link to="/register">
                      Create your workspace
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  {
                    title: 'JWT + Token Rotation',
                    desc: 'Short-lived access tokens paired with hashed, rotating refresh tokens and reuse detection.',
                  },
                  {
                    title: 'CSRF Protection',
                    desc: 'Double-submit cookie validation and explicit origin checks protect cookie endpoints.',
                  },
                  {
                    title: 'Tenant Scoping',
                    desc: 'Server-side membership verification on every tenant-scoped API request.',
                  },
                  {
                    title: 'RLS Ready',
                    desc: 'PostgreSQL Row-Level Security policies prepared in database documentation.',
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="rounded-xl border border-navy-200/80 bg-white p-5 shadow-card"
                  >
                    <ShieldCheck className="mb-3 h-5 w-5 text-indigo-600" />
                    <h3 className="text-sm font-semibold text-navy-900">{item.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-navy-500">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="container pb-20">
          <div className="relative overflow-hidden rounded-2xl bg-navy-900 px-6 py-14 text-center text-white sm:px-12">
            <div
              className="pointer-events-none absolute inset-0 opacity-30"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 50% 0%, rgba(99, 102, 241, 0.7) 0%, transparent 55%)',
              }}
            />
            <div className="relative mx-auto max-w-2xl space-y-5">
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                Ready to build your career command center?
              </h2>
              <p className="text-sm text-navy-300 sm:text-base">
                Create your free JobPilot AI workspace, complete your profile, and be ready the
                moment AI job discovery and matching go live.
              </p>
              <div className="pt-2">
                <Button size="xl" asChild>
                  <Link to={isAuthenticated ? '/dashboard' : '/register'}>
                    {isAuthenticated ? 'Open Dashboard' : 'Get Started'}
                    <ArrowRight className="h-4.5 w-4.5" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-navy-200/70 bg-navy-50/40 py-10">
        <div className="container flex flex-col items-center justify-between gap-4 sm:flex-row">
          <Logo to="/" size="sm" />
          <p className="text-xs text-navy-500">
            © {new Date().getFullYear()} JobPilot AI. Built as a Phase 1 multi-tenant SaaS
            foundation.
          </p>
          <div className="flex items-center gap-5 text-xs font-medium text-navy-500">
            <Link to="/login" className="hover:text-navy-900">
              Sign in
            </Link>
            <Link to="/register" className="hover:text-navy-900">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
