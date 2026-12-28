'use client';

import { Button } from '@/components/ui/button';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="w-full max-w-md rounded-md border border-border-subtle bg-surface p-6">
        <p className="font-mono text-xs uppercase tracking-wider text-ink-secondary">
          Application Error
        </p>
        <h1 className="mt-2 text-base font-semibold text-ink">
          Unable to render this view
        </h1>
        <p className="mt-1.5 text-sm text-ink-secondary">
          An unexpected client error occurred. You can retry loading the view or
          return to the operational overview.
        </p>
        <div className="mt-5 flex items-center gap-2">
          <Button onClick={reset} size="sm">
            Try again
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a href="/dashboard">Go to overview</a>
          </Button>
        </div>
      </div>
    </div>
  );
}
