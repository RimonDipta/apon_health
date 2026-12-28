import { Suspense } from 'react';
import { LoginForm } from '@/components/auth/LoginForm';

export default function LoginPage() {
  return (
    <div className="grid min-h-screen bg-canvas md:grid-cols-12">
      <section className="hidden flex-col justify-between border-r border-border-subtle bg-surface p-8 md:col-span-5 md:flex lg:p-10">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-forest text-white">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path
                  d="M12 5V19M5 12H19"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <div className="leading-none">
              <span className="block text-[15px] font-semibold tracking-tight text-ink">
                APON Health
              </span>
              <span className="mt-0.5 block text-[11px] font-medium text-ink-secondary">
                Clinical Operations
              </span>
            </div>
          </div>

          <div className="mt-14 max-w-sm space-y-3">
            <p className="font-mono text-[11px] uppercase tracking-wider text-forest">
              Multi-Branch Healthcare Platform
            </p>
            <h1 className="text-[24px] font-semibold leading-snug tracking-tight text-ink">
              Coordinated care, diagnostics, and branch operations in one
              workspace.
            </h1>
            <p className="text-[13px] leading-relaxed text-ink-secondary">
              Built for reception desks, consulting physicians, diagnostic
              laboratories, and branch leadership with strict branch-scoped
              access control.
            </p>
          </div>
        </div>

        <div className="space-y-2.5 border-t border-border-subtle pt-5 text-xs text-ink-secondary">
          <div className="flex items-center justify-between">
            <span>Business Timezone</span>
            <span className="font-mono text-ink">Asia/Dhaka (UTC+6)</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Session Security</span>
            <span className="font-mono text-ink">HTTP-Only JWT + CSRF</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Data Isolation</span>
            <span className="font-mono text-ink">Branch-Scoped RBAC</span>
          </div>
        </div>
      </section>

      <section className="flex flex-col items-center justify-center px-4 py-10 md:col-span-7">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex items-center gap-2.5 md:hidden">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-forest text-white">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path
                  d="M12 5V19M5 12H19"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <div className="leading-none">
              <span className="block text-[15px] font-semibold tracking-tight text-ink">
                APON Health
              </span>
              <span className="mt-0.5 block text-[11px] font-medium text-ink-secondary">
                Clinical Operations
              </span>
            </div>
          </div>

          <div className="rounded-md border border-border-subtle bg-surface p-6 sm:p-7">
            <div className="mb-5 border-b border-border-subtle pb-4">
              <h2 className="text-[16px] font-semibold tracking-tight text-ink">
                Sign in to your branch
              </h2>
              <p className="mt-1 text-xs text-ink-secondary">
                Enter your staff or clinician credentials to continue.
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

          <div className="mt-4 flex items-center justify-between px-1 text-[11px] text-ink-secondary">
            <span>APON Health Platform</span>
            <span className="font-mono">Asia/Dhaka · BDT</span>
          </div>
        </div>
      </section>
    </div>
  );
}
