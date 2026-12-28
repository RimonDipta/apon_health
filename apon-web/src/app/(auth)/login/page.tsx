import { Suspense } from 'react';
import { LoginForm } from '@/components/auth/LoginForm';

export default function LoginPage() {
  return (
    <div className="grid min-h-screen bg-canvas md:grid-cols-12">
      {/* Left: Quiet editorial brand column */}
      <section className="relative hidden flex-col justify-between overflow-hidden border-r border-border-subtle bg-surface p-10 md:col-span-5 md:flex lg:p-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full border border-forest/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-12 -right-12 h-48 w-48 rounded-full border border-forest/10"
        />

        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-forest text-white">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <path
                d="M12 4.5V19.5M4.5 12H19.5"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <span className="text-[15px] font-semibold tracking-tight text-ink">
            APON Health
          </span>
        </div>

        <div className="max-w-sm space-y-3">
          <h1 className="text-[28px] font-semibold leading-[1.18] tracking-tight text-ink">
            Clinical operations for multi-branch healthcare.
          </h1>
          <p className="text-[13.5px] leading-relaxed text-ink-secondary">
            Manage patient records, physician schedules, waiting-room queues,
            diagnostic reports, and BDT billing in one unified workspace.
          </p>
        </div>

        <p className="text-xs text-ink-secondary">
          APON Health · Healthcare & Diagnostic Operations
        </p>
      </section>

      {/* Right: Focused sign-in workspace */}
      <section className="flex flex-col items-center justify-center px-4 py-12 md:col-span-7">
        <div className="w-full max-w-[360px]">
          <div className="mb-8 flex items-center gap-2.5 md:hidden">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-forest text-white">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path
                  d="M12 4.5V19.5M4.5 12H19.5"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span className="text-[15px] font-semibold tracking-tight text-ink">
              APON Health
            </span>
          </div>

          <div className="rounded-md border border-border-subtle bg-surface p-6 sm:p-7">
            <div className="mb-5">
              <h2 className="text-[18px] font-semibold tracking-tight text-ink">
                Sign in
              </h2>
              <p className="mt-1 text-xs text-ink-secondary">
                Use your branch staff or clinician credentials.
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
        </div>
      </section>
    </div>
  );
}
