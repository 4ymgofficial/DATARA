'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogOut, Menu } from 'lucide-react';
import { signOut } from '@/lib/auth/auth-client';
import { Button, buttonClassName } from '@/components/ui/button';
import type { PortalVariant } from '@/components/navigation/dashboard-sidebar';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { NotificationBell } from './notification-bell';

interface TopbarProps {
  variant: PortalVariant;
  portalLabel: string;
  sectionTitle: string;
  userDisplayName: string;
  userEmail: string;
  primaryAction?: {
    readonly label: string;
    readonly href: string;
  };
  onOpenMobileMenu: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'DT';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

export function DashboardTopbar({
  variant,
  portalLabel,
  sectionTitle,
  userDisplayName,
  userEmail,
  primaryAction,
  onOpenMobileMenu,
}: TopbarProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      router.push('/login');
      router.refresh();
    }
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-[#0D1730]/95 backdrop-blur-md px-4 sm:px-6 lg:px-8 transition-colors duration-150">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="inline-flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-[#101D3A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 lg:hidden shrink-0 cursor-pointer"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden sm:inline text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {portalLabel}
          </span>
          <span className="hidden sm:inline text-slate-300 dark:text-slate-600" aria-hidden="true">
            /
          </span>
          <span className="truncate font-semibold text-[#101D3A] dark:text-white">
            {sectionTitle}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <div className="hidden md:flex items-center gap-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 px-2.5 py-1.5 text-xs">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#101D3A] dark:bg-[#287BFF] text-[10px] font-bold text-white">
            {getInitials(userDisplayName)}
          </span>
          <div className="flex flex-col leading-tight">
            <span className="font-semibold text-[#101D3A] dark:text-white max-w-[130px] truncate">
              {userDisplayName}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 max-w-[150px] truncate">
              {userEmail}
            </span>
          </div>
        </div>

        <ThemeToggle />
        <NotificationBell portalVariant={variant} />

        {primaryAction ? (
          <Link
            href={primaryAction.href}
            className={buttonClassName({ variant: 'primary', size: 'sm' })}
          >
            {primaryAction.label}
          </Link>
        ) : null}

        <Button
          variant="outline"
          size="sm"
          onClick={handleSignOut}
          disabled={signingOut}
          aria-label="Sign out"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">{signingOut ? 'Signing out...' : 'Sign Out'}</span>
        </Button>
      </div>
    </header>
  );
}
