'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut, X } from 'lucide-react';
import {
  NAVIGATION_ITEMS,
  SECTION_LABELS,
  type NavSection,
} from '@/config/navigation';
import { cn } from '@/lib/utils';
import { ROLE_LABELS, type UserProfile } from '@/types/auth';

interface SidebarProps {
  user: UserProfile;
  isOpen: boolean;
  onClose: () => void;
  onLogout: () => void;
}

const SECTIONS: NavSection[] = [
  'workspace',
  'patient_operations',
  'clinical_operations',
  'finance',
  'management',
];

export function Sidebar({ user, isOpen, onClose, onLogout }: SidebarProps) {
  const pathname = usePathname();
  const visibleItems = NAVIGATION_ITEMS.filter((item) =>
    item.roles.includes(user.role),
  );

  const initials = user.fullName
    .split(' ')
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-ink/20 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-58 shrink-0 flex-col border-r border-border-subtle bg-surface transition-transform duration-150 print:hidden lg:static lg:translate-x-0',
          isOpen ? 'translate-x-0' : '-translate-x-full',
        )}
        aria-label="Primary navigation"
      >
        <div className="flex h-13 items-center justify-between border-b border-border-subtle px-4">
          <Link href="/dashboard" className="flex items-center gap-2.5">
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
            <div className="leading-none">
              <span className="block text-[14px] font-semibold tracking-tight text-ink">
                APON Health
              </span>
              <span className="mt-0.5 block text-[10px] font-medium text-ink-secondary">
                Clinical Workspace
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-ink-secondary hover:bg-muted hover:text-ink lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3.5">
          {SECTIONS.map((section) => {
            const items = visibleItems.filter(
              (item) => item.section === section,
            );
            if (items.length === 0) return null;

            return (
              <div key={section}>
                <p className="mb-1 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-ink-secondary/75">
                  {SECTION_LABELS[section]}
                </p>
                <ul className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      pathname === item.href ||
                      pathname.startsWith(`${item.href}/`);

                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={onClose}
                          className={cn(
                            'relative flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors',
                            isActive
                              ? 'bg-sage/80 text-forest'
                              : 'text-ink-secondary hover:bg-muted/70 hover:text-ink',
                          )}
                        >
                          {isActive && (
                            <span
                              aria-hidden="true"
                              className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-full bg-forest"
                            />
                          )}
                          <Icon
                            className={cn(
                              'h-4 w-4 shrink-0',
                              isActive ? 'text-forest' : 'text-ink-secondary',
                            )}
                          />
                          <span>{item.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className="border-t border-border-subtle p-2.5">
          <div className="flex items-center justify-between gap-2 rounded-md border border-border-subtle bg-canvas px-2.5 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sage font-mono text-[11px] font-semibold text-forest">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-ink">
                  {user.fullName}
                </p>
                <p className="truncate text-[10px] text-ink-secondary">
                  {ROLE_LABELS[user.role]}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title="Sign out"
              className="rounded-sm p-1 text-ink-secondary hover:bg-muted hover:text-ink"
              aria-label="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
