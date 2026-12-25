import type { ReactNode } from 'react';
import { ShieldCheck, Layers, Sparkles } from 'lucide-react';
import { Logo } from '@/components/shared/Logo';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Left Brand Panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden border-r border-navy-200/80 bg-navy-900 p-10 text-white lg:flex">
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, rgba(99, 102, 241, 0.55) 0%, transparent 45%), radial-gradient(circle at 80% 80%, rgba(79, 70, 229, 0.4) 0%, transparent 40%)',
          }}
        />
        <div className="relative z-10">
          <div className="inline-flex items-center rounded-xl bg-white/95 px-3 py-2 shadow-sm">
            <Logo to="/" size="sm" />
          </div>
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <h2 className="text-3xl font-bold leading-tight tracking-tight text-white">
            Your Career.
            <br />
            <span className="text-indigo-300">Powered by AI.</span>
          </h2>
          <p className="text-sm leading-relaxed text-navy-300">
            Build your multi-tenant career workspace once. Discover authorized roles, analyze fit,
            tailor ATS-friendly resumes, and track every application from a single calm command
            center.
          </p>

          <div className="space-y-4 pt-4">
            <div className="flex items-start gap-3.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-indigo-300 ring-1 ring-inset ring-white/10">
                <ShieldCheck className="h-4.5 w-4.5" />
              </div>
              <div>
                <p className="text-sm font-medium text-white">Enterprise-grade auth</p>
                <p className="text-xs text-navy-300">
                  Short-lived JWTs, HTTP-only rotating refresh tokens, and CSRF protection.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-indigo-300 ring-1 ring-inset ring-white/10">
                <Layers className="h-4.5 w-4.5" />
              </div>
              <div>
                <p className="text-sm font-medium text-white">Isolated workspaces</p>
                <p className="text-xs text-navy-300">
                  Personal tenant created on signup with strict membership checks on every API call.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-indigo-300 ring-1 ring-inset ring-white/10">
                <Sparkles className="h-4.5 w-4.5" />
              </div>
              <div>
                <p className="text-sm font-medium text-white">Built for upcoming AI modules</p>
                <p className="text-xs text-navy-300">
                  Phase 1 establishes the core platform ready for matching and resume generation.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-navy-400">
          © {new Date().getFullYear()} JobPilot AI. Phase 1 Foundation.
        </p>
      </div>

      {/* Right Form Panel */}
      <div className="flex flex-col items-center justify-center bg-background px-4 py-10 sm:px-8">
        <div className="w-full max-w-[420px] space-y-6">
          <div className="flex justify-center lg:hidden">
            <Logo to="/" size="md" />
          </div>

          <div className="rounded-2xl border border-navy-200/80 bg-white p-7 shadow-soft sm:p-8">
            <div className="mb-6 space-y-1.5 text-center lg:text-left">
              <h1 className="text-2xl font-bold tracking-tight text-navy-900">{title}</h1>
              <p className="text-sm text-navy-500">{subtitle}</p>
            </div>
            {children}
          </div>

          {footer && <div className="text-center text-sm text-navy-500">{footer}</div>}
        </div>
      </div>
    </div>
  );
}
