'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, Menu, X } from 'lucide-react';
import { PUBLIC_NAV_LINKS } from '@/config/navigation';
import { resolveHomeRouteForRole } from '@/lib/security/rbac';
import { AccountRole } from '@/types/domain';
import { BrandWordmark } from '@/components/shared/brand-logo';
import { buttonClassName } from '@/components/ui/button';
import { cn } from '@/lib/utils/cn';
import { ThemeToggle } from '@/components/theme/theme-toggle';

export interface PublicHeaderSessionSummary {
  readonly name: string;
  readonly role: AccountRole;
}

export function PublicHeader({
  sessionSummary = null,
}: {
  sessionSummary?: PublicHeaderSessionSummary | null;
}) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const primaryHref = sessionSummary ? resolveHomeRouteForRole(sessionSummary.role) : '/register';
  const primaryLabel = sessionSummary ? 'Open Portal' : 'Get Started';

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#0B142C]/90 backdrop-blur-md transition-colors duration-150">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        <BrandWordmark href="/" tone="auto" />

        <nav aria-label="Primary" className="hidden md:flex items-center gap-7">
          {PUBLIC_NAV_LINKS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#287BFF] rounded-xs',
                  active
                    ? 'text-[#287BFF] dark:text-[#60A5FA]'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#101D3A] dark:hover:text-white',
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <ThemeToggle />

          {!sessionSummary ? (
            <Link
              href="/login"
              className="hidden sm:inline-flex min-h-[38px] items-center px-3 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-[#101D3A] dark:hover:text-white whitespace-nowrap shrink-0 transition-colors"
            >
              Sign In
            </Link>
          ) : null}

          <Link
            href={primaryHref}
            className={cn(buttonClassName({ variant: 'primary', size: 'md' }), 'hidden sm:inline-flex')}
          >
            <span>{primaryLabel}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-[#101D3A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 md:hidden cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen ? (
        <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] px-4 py-4 md:hidden shadow-lg">
          <nav aria-label="Mobile" className="flex flex-col gap-1.5">
            {PUBLIC_NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-[#101D3A] dark:hover:text-white"
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-2 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">Appearance</span>
              <ThemeToggle variant="labeled" />
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2.5 border-t border-slate-100 dark:border-slate-800 pt-3">
              {!sessionSummary ? (
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className={buttonClassName({ variant: 'outline', size: 'md', fullWidth: true })}
                >
                  Sign In
                </Link>
              ) : null}
              <Link
                href={primaryHref}
                onClick={() => setMobileMenuOpen(false)}
                className={cn(
                  buttonClassName({ variant: 'primary', size: 'md', fullWidth: true }),
                  sessionSummary && 'col-span-2',
                )}
              >
                {primaryLabel}
              </Link>
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
