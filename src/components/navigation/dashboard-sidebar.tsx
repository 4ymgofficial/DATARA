'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft, X } from 'lucide-react';
import type { NavItem } from '@/config/navigation';
import { BrandWordmark } from '@/components/shared/brand-logo';
import { NavIcon } from '@/components/navigation/nav-icon';
import { cn } from '@/lib/utils/cn';

export type PortalVariant = 'customer' | 'reseller' | 'admin';

interface SidebarProps {
  variant: PortalVariant;
  portalTitle: string;
  items: readonly NavItem[];
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const variantContainerClasses: Record<PortalVariant, string> = {
  customer:
    'bg-white dark:bg-[#0D1730] border-r border-slate-200/90 dark:border-slate-800 text-[#101D3A] dark:text-slate-100 transition-colors duration-150',
  reseller: 'bg-[#172F62] border-r border-[#101D3A] text-white',
  admin: 'bg-[#101D3A] border-r border-slate-800/90 text-white',
};

function groupNavItems(items: readonly NavItem[]): Array<{ group: string | null; items: NavItem[] }> {
  const groups: Array<{ group: string | null; items: NavItem[] }> = [];
  for (const item of items) {
    const groupName = item.group ?? null;
    const last = groups[groups.length - 1];
    if (last && last.group === groupName) {
      last.items.push(item);
    } else {
      groups.push({ group: groupName, items: [item] });
    }
  }
  return groups;
}

export function DashboardSidebar({
  variant,
  portalTitle,
  items,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const pathname = usePathname();
  const isDarkRail = variant === 'reseller' || variant === 'admin';
  const grouped = groupNavItems(items);

  const sidebarContent = (
    <div className={cn('flex h-full w-[260px] flex-col', variantContainerClasses[variant])}>
      <div
        className={cn(
          'flex h-16 items-center justify-between px-5 border-b shrink-0',
          isDarkRail ? 'border-white/10' : 'border-slate-200/80 dark:border-slate-800',
        )}
      >
        <BrandWordmark href="/" tone={isDarkRail ? 'light' : 'auto'} />
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation drawer"
          className={cn(
            'inline-flex h-9 w-9 items-center justify-center rounded-lg lg:hidden cursor-pointer',
            isDarkRail
              ? 'text-slate-300 hover:bg-white/10'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800',
          )}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-5 pt-4 pb-1 shrink-0">
        <span
          className={cn(
            'inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold tracking-wide uppercase',
            isDarkRail
              ? 'bg-white/10 text-[#93C5FD]'
              : 'bg-[#E8F0FF] dark:bg-[#172F62] text-[#172F62] dark:text-[#93C5FD]',
          )}
        >
          {portalTitle}
        </span>
      </div>

      <nav
        aria-label={`${portalTitle} navigation`}
        className="flex-1 space-y-4 overflow-y-auto px-3 py-3"
      >
        {grouped.map((section, idx) => (
          <div key={section.group ?? `group-${idx}`} className="space-y-1">
            {section.group ? (
              <p
                className={cn(
                  'px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider',
                  isDarkRail ? 'text-slate-400' : 'text-slate-400 dark:text-slate-500',
                )}
              >
                {section.group}
              </p>
            ) : null}

            {section.items.map((item) => {
              const isRoot =
                item.href === '/dashboard' || item.href === '/reseller' || item.href === '/admin';
              const active = isRoot
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(`${item.href}/`);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onCloseMobile}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex min-h-[40px] items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#287BFF]',
                    isDarkRail
                      ? active
                        ? 'bg-[#287BFF] text-white shadow-xs'
                        : 'text-slate-200/90 hover:bg-white/10 hover:text-white'
                      : active
                        ? 'bg-[#E8F0FF] dark:bg-[#172F62] text-[#172F62] dark:text-white font-semibold'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-[#101D3A] dark:hover:text-white',
                  )}
                >
                  <NavIcon
                    name={item.icon}
                    className={cn(
                      'h-4 w-4 shrink-0',
                      active
                        ? isDarkRail
                          ? 'text-white'
                          : 'text-[#287BFF] dark:text-[#60A5FA]'
                        : 'opacity-80',
                    )}
                  />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div
        className={cn(
          'border-t p-3 shrink-0',
          isDarkRail ? 'border-white/10' : 'border-slate-200/80 dark:border-slate-800',
        )}
      >
        <Link
          href="/"
          onClick={onCloseMobile}
          className={cn(
            'inline-flex min-h-[40px] w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors',
            isDarkRail
              ? 'text-slate-300 hover:bg-white/10 hover:text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#101D3A] dark:hover:text-white',
          )}
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Public Site</span>
        </Link>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        {sidebarContent}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#101D3A]/60 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full">{sidebarContent}</div>
        </div>
      ) : null}
    </>
  );
}
