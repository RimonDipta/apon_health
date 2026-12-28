'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Building2,
  ChevronRight,
  LogOut,
  Menu,
  Search,
} from 'lucide-react';
import { useBranchFilter } from '@/components/providers/BranchProvider';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NAVIGATION_ITEMS, SECTION_LABELS } from '@/config/navigation';
import { apiClient } from '@/lib/api-client';
import type { UserProfile } from '@/types/auth';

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
  const router = useRouter();
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const notifRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const { branches, selectedBranchId, setSelectedBranchId, activeBranch } =
    useBranchFilter();

  const canQuickSearch = user.role !== 'PATIENT';

  useEffect(() => {
    if (!notifOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [notifOpen]);

  useEffect(() => {
    if (!canQuickSearch) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canQuickSearch]);

  const { data: quickPatients } = useQuery({
    queryKey: ['quick-search-patients', searchQuery],
    enabled: searchOpen && canQuickSearch && searchQuery.trim().length >= 2,
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: {
          items: Array<{
            id: string;
            mrn: string;
            fullName: string;
            phone: string;
          }>;
        };
      }>('/patients', { params: { search: searchQuery.trim(), limit: 8 } });
      return res.data.data.items;
    },
  });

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

        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13px]">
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
        {canQuickSearch && (
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="hidden items-center gap-2 rounded-xl border border-border-subtle bg-canvas px-3 py-1.5 text-xs text-ink-secondary transition-colors hover:bg-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/40 sm:flex"
          >
            <Search className="h-3.5 w-3.5" />
            <span>Search patients...</span>
            <kbd className="rounded border border-border-subtle bg-surface px-1.5 py-0.5 font-mono text-[11px] text-ink-secondary">
              ⌘K
            </kbd>
          </button>
        )}
        <div className="flex items-center gap-1.5 rounded-xl border border-border-subtle bg-canvas px-3 py-1.5 text-xs">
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

        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            aria-expanded={notifOpen}
            aria-haspopup="true"
            className="relative rounded-xl border border-border-subtle bg-surface p-2 text-ink-secondary hover:bg-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/40"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            {(notifData?.unreadCount ?? 0) > 0 && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-forest" />
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-11 z-50 w-80 rounded-2xl border border-border-subtle bg-surface p-3.5 shadow-sm">
              <div className="mb-2 flex items-center justify-between border-b border-border-subtle pb-2">
                <span className="text-xs font-semibold text-ink">
                  Notifications ({notifData?.unreadCount ?? 0} unread)
                </span>
                <button
                  type="button"
                  onClick={() => void markAllMutation.mutateAsync()}
                  className="text-xs font-medium text-forest hover:underline"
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
                      className={`rounded-xl border border-border-subtle p-2.5 text-xs ${
                        n.isRead ? 'bg-surface' : 'bg-sage/40'
                      }`}
                    >
                      <p className="font-medium text-ink">{n.title}</p>
                      <p className="mt-0.5 text-xs text-ink-secondary">
                        {n.message}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={isLoggingOut}
          onClick={onLogout}
          title="Sign out"
          className="rounded-md border border-border-subtle bg-surface p-1.5 text-ink-secondary hover:bg-muted hover:text-ink lg:hidden"
          aria-label="Sign out"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>

      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Quick Patient Search</DialogTitle>
            <DialogDescription>
              Search by patient name, MRN, or phone number across branches.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Type at least 2 characters (e.g. Nadia or APON-2026)..."
            />
            {searchQuery.trim().length >= 2 && (
              <div className="max-h-64 divide-y divide-border-subtle overflow-y-auto rounded-xl border border-border-subtle">
                {!quickPatients || quickPatients.length === 0 ? (
                  <p className="p-4 text-center text-sm text-ink-secondary">
                    No matching patients found.
                  </p>
                ) : (
                  quickPatients.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        setSearchQuery('');
                        router.push(`/patients/${p.id}`);
                      }}
                      className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-sage/40"
                    >
                      <div>
                        <p className="font-medium text-ink">{p.fullName}</p>
                        <p className="font-mono text-xs text-ink-secondary">
                          {p.mrn} · {p.phone}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-ink-secondary" />
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </header>
  );
}
