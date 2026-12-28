import { Suspense } from 'react';
import { LoginForm } from '@/components/auth/LoginForm';

export default function LoginPage() {
  return (
    <div className="grid min-h-screen bg-canvas lg:grid-cols-12">
      <section className="hidden flex-col justify-between border-r border-border-subtle bg-surface p-10 lg:col-span-5 lg:flex">
        <div>
          <div className="flex items-baseline gap-2.5">
            <span className="text-lg font-semibold tracking-tight text-ink">
              APON
            </span>
            <span className="text-xs font-medium text-ink-secondary">
              Healthcare Operations
            </span>
          </div>

          <div className="mt-16 max-w-sm space-y-4">
            <p className="font-mono text-[11px] uppercase tracking-wider text-forest">
              Multi-Branch Clinical Platform
            </p>
            <h1 className="text-2xl font-semibold leading-snug tracking-tight text-ink">
              Coordinated care, diagnostics, and branch operations in one
              clinical workspace.
            </h1>
            <p className="text-sm leading-relaxed text-ink-secondary">
              Designed for reception desks, consulting physicians, diagnostic
              laboratories, and branch leadership with strict branch-level
              access control.
            </p>
          </div>
        </div>

        <div className="space-y-3 border-t border-border-subtle pt-6 text-xs text-ink-secondary">
          <div className="flex items-center justify-between">
            <span>Supported Roles</span>
            <span className="font-mono text-ink">6 Role Profiles</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Session Security</span>
            <span className="font-mono text-ink">HTTP-Only JWT</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Data Isolation</span>
            <span className="font-mono text-ink">Branch-Scoped RBAC</span>
          </div>
        </div>
      </section>

      <section className="flex flex-col items-center justify-center px-4 py-12 lg:col-span-7">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-baseline gap-2 lg:hidden">
            <span className="text-lg font-semibold tracking-tight text-ink">
              APON
            </span>
            <span className="text-xs font-medium text-ink-secondary">
              Healthcare Operations
            </span>
          </div>

          <div className="rounded-md border border-border-subtle bg-surface p-6 sm:p-7">
            <div className="mb-6">
              <h2 className="text-base font-semibold tracking-tight text-ink">
                Sign in to your branch
              </h2>
              <p className="mt-1 text-xs text-ink-secondary">
                Use your staff or clinician credentials to access APON
                operations.
              </p>
            </div>

            <Suspense
              fallback={
                <p className="text-xs text-ink-secondary">
                  Loading sign-in form...
                </p>
              }
            >
              <LoginForm />
            </Suspense>
          </div>

          <div className="mt-4 flex items-center justify-between px-1 text-xs text-ink-secondary">
            <span>APON Health Platform</span>
            <span>HTTP-Only Cookie Session</span>
          </div>
        </div>
      </section>
    </div>
  );
}
