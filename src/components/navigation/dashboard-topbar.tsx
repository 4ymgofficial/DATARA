'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogOut, Menu } from 'lucide-react';
import { signOut } from '@/lib/auth/auth-client';
import { Button, buttonClassName } from '@/components/ui/button';
import type { PortalVariant } from '@/components/navigation/dashboard-sidebar';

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

import { ThemeToggle } from '@/components/theme/theme-toggle';
import { NotificationBell } from './notification-bell';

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
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] px-4 sm:px-6 lg:px-8 transition-colors duration-150">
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
          <span className="hidden sm:inline text-slate-500 dark:text-slate-400 whitespace-nowrap">{portalLabel}</span>
          <span className="hidden sm:inline text-slate-300 dark:text-slate-600" aria-hidden="true">/</span>
          <span className="truncate font-semibold text-[#101D3A] dark:text-white">{sectionTitle}</span>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <div className="hidden md:flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <span className="font-medium text-[#101D3A] dark:text-white">{userDisplayName}</span>
          <span aria-hidden="true">·</span>
          <span className="text-slate-500 dark:text-slate-400">{userEmail}</span>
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
