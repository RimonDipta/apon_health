'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '@/components/providers/AuthProvider';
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
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <div className="flex items-center gap-3 text-xs text-ink-secondary">
          <span className="h-2 w-2 animate-pulse rounded-full bg-forest" />
          <span>Verifying clinical session...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      <Sidebar
        user={user}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onLogout={() => void logout()}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          user={user}
          onOpenSidebar={() => setSidebarOpen(true)}
          onLogout={() => void logout()}
          isLoggingOut={isLoggingOut}
        />
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
