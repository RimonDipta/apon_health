'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Bell, Building2, LogOut, Menu } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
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
  const [notifOpen, setNotifOpen] = useState(false);
  const queryClient = useQueryClient();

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

  return (
    <header className="relative flex h-14 shrink-0 items-center justify-between border-b border-border-subtle bg-surface px-4 lg:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="rounded-md p-1.5 text-ink-secondary hover:bg-muted hover:text-ink lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 text-xs text-ink-secondary">
          <Building2 className="h-3.5 w-3.5 text-forest" />
          <span className="font-medium text-ink">
            {user.primaryBranch ? user.primaryBranch.name : 'All Branches'}
          </span>
          {user.primaryBranch && (
            <span className="hidden font-mono text-[11px] text-ink-secondary sm:inline">
              ({user.primaryBranch.code})
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            className="relative rounded-md p-1.5 text-ink-secondary hover:bg-muted hover:text-ink"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            {(notifData?.unreadCount ?? 0) > 0 && (
              <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-forest" />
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
                <p className="py-3 text-xs text-ink-secondary">
                  No notifications.
                </p>
              ) : (
                <ul className="max-h-64 space-y-2 overflow-y-auto">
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

        <Badge variant="sage" className="hidden sm:inline-flex">
          {ROLE_LABELS[user.role]}
        </Badge>

        <div className="flex items-center gap-2.5 border-l border-border-subtle pl-3">
          <div className="text-right">
            <p className="text-xs font-medium text-ink">{user.fullName}</p>
            <p className="font-mono text-[11px] text-ink-secondary">
              {user.email}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            disabled={isLoggingOut}
            title="Sign out"
            className="rounded-md p-1.5 text-ink-secondary hover:bg-muted hover:text-ink disabled:opacity-50"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
