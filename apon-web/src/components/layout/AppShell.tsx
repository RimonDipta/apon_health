'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '@/components/providers/AuthProvider';
import { Skeleton } from '@/components/ui/skeleton';
import { Header } from './Header';
import { Sidebar } from './Sidebar';

export function AppShell({ children }: { children: ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, isLoading, logout, isLoggingOut } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  if (isLoading || !user) {
    return (
      <div className="flex min-h-screen bg-canvas">
        <div className="hidden w-60 shrink-0 border-r border-border-subtle bg-surface p-4 lg:block">
          <Skeleton className="h-7 w-32" />
          <div className="mt-6 space-y-2.5">
            {Array.from({ length: 7 }).map((_, i) => (
              <Skeleton key={i} className="h-7 w-full" />
            ))}
          </div>
        </div>
        <div className="flex flex-1 flex-col">
          <div className="flex h-13 items-center justify-between border-b border-border-subtle bg-surface px-6">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-7 w-36" />
          </div>
          <div className="mx-auto w-full max-w-[1400px] space-y-4 px-6 py-6">
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-64 w-full" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-canvas text-ink">
      <Sidebar
        user={user}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onLogout={() => void logout()}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Header
          user={user}
          onOpenSidebar={() => setSidebarOpen(true)}
          onLogout={() => void logout()}
          isLoggingOut={isLoggingOut}
        />
        <main className="flex-1 overflow-y-auto px-4 py-6 lg:px-8">
          <div className="mx-auto w-full max-w-[1440px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
