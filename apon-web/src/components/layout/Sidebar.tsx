'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { X } from 'lucide-react';
import {
  NAVIGATION_ITEMS,
  SECTION_LABELS,
  type NavItem,
} from '@/config/navigation';
import { cn } from '@/lib/utils';
import type { UserRole } from '@/types/auth';

interface SidebarProps {
  role: UserRole;
  isOpen: boolean;
  onClose: () => void;
}

const SECTIONS: NavItem['section'][] = [
  'operations',
  'clinical',
  'administration',
];

export function Sidebar({ role, isOpen, onClose }: SidebarProps) {
  const pathname = usePathname();
  const visibleItems = NAVIGATION_ITEMS.filter((item) =>
    item.roles.includes(role),
  );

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
          'fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r border-border-subtle bg-surface transition-transform duration-150 lg:static lg:translate-x-0',
          isOpen ? 'translate-x-0' : '-translate-x-full',
        )}
        aria-label="Primary navigation"
      >
        <div className="flex h-14 items-center justify-between border-b border-border-subtle px-5">
          <Link href="/dashboard" className="flex items-baseline gap-2">
            <span className="text-base font-semibold tracking-tight text-ink">
              APON
            </span>
            <span className="text-[11px] font-medium text-ink-secondary">
              Healthcare Operations
            </span>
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

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {SECTIONS.map((section) => {
            const items = visibleItems.filter(
              (item) => item.section === section,
            );
            if (items.length === 0) return null;

            return (
              <div key={section}>
                <p className="mb-1.5 px-2.5 text-[11px] font-medium uppercase tracking-wider text-ink-secondary">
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
                            'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors',
                            isActive
                              ? 'bg-sage text-forest'
                              : 'text-ink-secondary hover:bg-muted hover:text-ink',
                          )}
                        >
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

        <div className="border-t border-border-subtle px-4 py-3">
          <p className="font-mono text-[11px] text-ink-secondary">
            v0.1.0 · Foundation
          </p>
        </div>
      </aside>
    </>
  );
}
