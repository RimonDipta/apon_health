import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="w-full max-w-md rounded-md border border-border-subtle bg-surface p-6">
        <p className="font-mono text-xs text-ink-secondary">404 · NOT FOUND</p>
        <h1 className="mt-2 text-base font-semibold text-ink">
          Page not found
        </h1>
        <p className="mt-1.5 text-sm text-ink-secondary">
          The requested operational route does not exist or has moved.
        </p>
        <div className="mt-5">
          <Button asChild size="sm">
            <Link href="/dashboard">Return to overview</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
