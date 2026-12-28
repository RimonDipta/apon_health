'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Bell, Building2, ChevronRight, LogOut, Menu } from 'lucide-react';
import { useBranchFilter } from '@/components/providers/BranchProvider';
import { Badge } from '@/components/ui/badge';
import { NAVIGATION_ITEMS, SECTION_LABELS } from '@/config/navigation';
import { apiClient } from '@/lib/api-client';
import { ROLE_LABELS, type UserProfile } from '@/types/auth';

interface HeaderProps {
  user: UserProfile;
  onOpenSidebar: () => void;
  onLogout: () => void;
  isLoggingOut: boolean;
}

interface NotificationItem {
  id: string;
  category: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export function Header({
  user,
  onOpenSidebar,
  onLogout,
  isLoggingOut,
}: HeaderProps) {
  const pathname = usePathname();
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const queryClient = useQueryClient();
  const { branches, selectedBranchId, setSelectedBranchId, activeBranch } =
    useBranchFilter();

  const currentNav = NAVIGATION_ITEMS.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: { items: NotificationItem[]; unreadCount: number };
      }>('/notifications');
      return res.data.data;
    },
    refetchInterval: 60_000,
  });

  const markAllMutation = useMutation({
    mutationFn: () => apiClient.patch('/notifications/read-all'),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const showBranchSelector =
    user.role === 'SUPER_ADMIN' || branches.length > 1;

  return (
    <header className="relative flex h-13 shrink-0 items-center justify-between border-b border-border-subtle bg-surface px-4 print:hidden lg:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="rounded-md p-1.5 text-ink-secondary hover:bg-muted hover:text-ink lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="h-4.5 w-4.5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs">
          <Link
            href="/dashboard"
            className="hidden font-medium text-ink-secondary hover:text-ink sm:inline"
          >
            APON
          </Link>
          {currentNav && (
            <>
              <ChevronRight className="hidden h-3.5 w-3.5 text-ink-secondary/60 sm:inline" />
              <span className="hidden text-ink-secondary md:inline">
                {SECTION_LABELS[currentNav.section]}
              </span>
              <ChevronRight className="hidden h-3.5 w-3.5 text-ink-secondary/60 md:inline" />
              <span className="font-medium text-ink">{currentNav.label}</span>
            </>
          )}
        </nav>
      </div>

      <div className="flex items-center gap-2.5">
        <div className="flex items-center gap-1.5 rounded-md border border-border-subtle bg-canvas px-2.5 py-1 text-xs">
          <Building2 className="h-3.5 w-3.5 shrink-0 text-forest" />
          {showBranchSelector ? (
            <select
              aria-label="Select active branch"
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              className="bg-transparent text-xs font-medium text-ink focus:outline-none"
            >
              {user.role === 'SUPER_ADMIN' && (
                <option value="">All Branches</option>
              )}
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          ) : (
            <span className="font-medium text-ink">
              {activeBranch ? activeBranch.code : 'All Branches'}
            </span>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen(false);
              setNotifOpen((v) => !v);
            }}
            className="relative rounded-md border border-border-subtle bg-surface p-1.5 text-ink-secondary hover:bg-muted hover:text-ink"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            {(notifData?.unreadCount ?? 0) > 0 && (
              <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-forest" />
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-10 z-50 w-80 rounded-md border border-border-subtle bg-surface p-3 shadow-sm">
              <div className="mb-2 flex items-center justify-between border-b border-border-subtle pb-2">
                <span className="text-xs font-semibold text-ink">
                  Notifications ({notifData?.unreadCount ?? 0} unread)
                </span>
                <button
                  type="button"
                  onClick={() => void markAllMutation.mutateAsync()}
                  className="text-[11px] font-medium text-forest hover:underline"
                >
                  Mark all read
                </button>
              </div>
              {!notifData || notifData.items.length === 0 ? (
                <p className="py-4 text-center text-xs text-ink-secondary">
                  No notifications yet.
                </p>
              ) : (
                <ul className="max-h-64 space-y-1.5 overflow-y-auto">
                  {notifData.items.slice(0, 8).map((n) => (
                    <li
                      key={n.id}
                      className={`rounded-sm border border-border-subtle p-2 text-xs ${
                        n.isRead ? 'bg-surface' : 'bg-sage/40'
                      }`}
                    >
                      <p className="font-medium text-ink">{n.title}</p>
                      <p className="mt-0.5 text-[11px] text-ink-secondary">
                        {n.message}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen(false);
              setProfileOpen((v) => !v);
            }}
            className="flex items-center gap-2 rounded-md border border-border-subtle bg-surface px-2.5 py-1 text-xs hover:bg-muted"
          >
            <span className="hidden font-medium text-ink sm:inline">
              {user.fullName}
            </span>
            <Badge variant="sage">{ROLE_LABELS[user.role]}</Badge>
          </button>

          {profileOpen && (
            <div className="absolute right-0 top-10 z-50 w-56 rounded-md border border-border-subtle bg-surface p-2 shadow-sm">
              <div className="border-b border-border-subtle px-2 py-1.5">
                <p className="text-xs font-medium text-ink">{user.fullName}</p>
                <p className="truncate font-mono text-[11px] text-ink-secondary">
                  {user.email}
                </p>
              </div>
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={onLogout}
                className="mt-1 flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs text-ink-secondary hover:bg-muted hover:text-ink"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{isLoggingOut ? 'Signing out...' : 'Sign out'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
