import { Suspense } from 'react';
import {
  ArrowDown,
  CalendarCheck2,
  Check,
  FlaskConical,
  ListOrdered,
  Users,
} from 'lucide-react';
import { LoginForm } from '@/components/auth/LoginForm';
import { ScrollReveal } from '@/components/ui/scroll-reveal';

const CAPABILITIES = [
  {
    icon: Users,
    title: 'Centralized Patient Registry',
    description:
      'One unique medical record number per patient across every branch, with automatic duplicate detection at registration.',
  },
  {
    icon: CalendarCheck2,
    title: 'Conflict-Free Scheduling',
    description:
      'Multi-branch physician rosters with break windows, leave overrides, and database-enforced double-booking protection.',
  },
  {
    icon: ListOrdered,
    title: 'Live Queue & Token Console',
    description:
      'Atomic daily serial generation, waiting-room display boards, and real-time updates across reception and doctor desks.',
  },
  {
    icon: FlaskConical,
    title: 'Lab Workflow & BDT Billing',
    description:
      'Sample barcode tracking, doctor report sign-off, partial payments, and auditable refunds in one connected flow.',
  },
] as const;

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Hero + Sign-In */}
      <div className="relative overflow-hidden border-b border-border-subtle bg-surface">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-45"
          style={{
            backgroundImage:
              'linear-gradient(to right, #E6E9E5 1px, transparent 1px), linear-gradient(to bottom, #E6E9E5 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_22%_18%,rgba(36,92,72,0.09),transparent_55%)]"
        />

        <div className="relative mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
          <header className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-md bg-forest text-white">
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
                  <circle
                    cx="12"
                    cy="12"
                    r="9"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    strokeOpacity="0.35"
                  />
                </svg>
              </span>
              <span className="text-[15px] font-semibold tracking-tight text-ink">
                APON Health
              </span>
            </div>

            <a
              href="#capabilities"
              className="text-xs font-medium text-ink-secondary hover:text-ink"
            >
              Platform Overview
            </a>
          </header>

          <div className="grid items-center gap-10 py-14 md:grid-cols-12 md:py-20 lg:gap-16">
            <div className="space-y-6 md:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-forest/20 bg-sage px-3 py-1 text-[11px] font-medium text-forest">
                <span className="h-1.5 w-1.5 rounded-full bg-forest" />
                Multi-Branch Clinic & Diagnostic Operations
              </div>

              <h1 className="max-w-xl text-3xl font-semibold leading-[1.12] tracking-tight text-ink sm:text-[40px]">
                Run every clinic branch, lab desk, and billing counter from one
                calm workspace.
              </h1>

              <p className="max-w-lg text-[14px] leading-relaxed text-ink-secondary">
                APON Health replaces disconnected spreadsheets and paper tokens
                with conflict-free appointment booking, real-time patient
                queues, traceable diagnostics, and exact BDT invoicing.
              </p>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1 text-xs text-ink-secondary">
                <div className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 text-forest" />
                  <span>Zero double-bookings</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 text-forest" />
                  <span>Live waiting room sync</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 text-forest" />
                  <span>Full BDT payment ledger</span>
                </div>
              </div>

              <div className="pt-2">
                <a
                  href="#capabilities"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-forest hover:underline"
                >
                  <span>Explore operational modules</span>
                  <ArrowDown className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            <div className="md:col-span-5" id="signin">
              <div className="rounded-lg border border-border-subtle bg-surface p-6 shadow-[0_12px_36px_rgba(32,41,35,0.06)] sm:p-7">
                <div className="mb-5 border-b border-border-subtle pb-4">
                  <h2 className="text-[16px] font-semibold tracking-tight text-ink">
                    Sign in to your workspace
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
            </div>
          </div>
        </div>
      </div>

      {/* Capabilities Bento */}
      <section
        id="capabilities"
        className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8"
      >
        <ScrollReveal>
          <div className="max-w-xl">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-forest">
              Platform Capabilities
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
              Built for real daily clinic & laboratory workflows.
            </h2>
            <p className="mt-2 text-[13.5px] text-ink-secondary">
              Every module is connected so reception, doctors, lab technicians,
              and branch managers work from the same live record.
            </p>
          </div>
        </ScrollReveal>

        <div className="mt-10 grid gap-4 sm:grid-cols-2">
          {CAPABILITIES.map((item, idx) => {
            const Icon = item.icon;
            return (
              <ScrollReveal key={item.title} delayMs={idx * 75}>
                <div className="h-full rounded-lg border border-border-subtle bg-surface p-6 transition-colors hover:border-forest/40">
                  <div className="flex h-9 w-9 items-center justify-center rounded-md bg-sage text-forest">
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <h3 className="mt-4 text-[15px] font-semibold text-ink">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-ink-secondary">
                    {item.description}
                  </p>
                </div>
              </ScrollReveal>
            );
          })}
        </div>
      </section>

      <footer className="border-t border-border-subtle bg-surface py-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 text-xs text-ink-secondary sm:px-6 lg:px-8">
          <span>APON Health</span>
          <span>Healthcare & Diagnostic Operations</span>
        </div>
      </footer>
    </div>
  );
}
