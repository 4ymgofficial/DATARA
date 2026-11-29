import Link from 'next/link';
import type { ReactNode } from 'react';
import { isDatabaseConfigured } from '@/services/database/client';
import { BrandWordmark } from '@/components/shared/brand-logo';

import { ThemeToggle } from '@/components/theme/theme-toggle';

export const dynamic = 'force-dynamic';

export default function AuthLayout({ children }: { children: ReactNode }) {
  const dbReady = isDatabaseConfigured();

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-canvas)] text-[var(--color-ink-primary)] dark:bg-[#091024] dark:text-slate-100 transition-colors duration-150">
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <BrandWordmark href="/" tone="auto" />
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link
              href="/"
              className="text-sm font-medium text-slate-600 dark:text-slate-300 transition-colors hover:text-[#101D3A] dark:hover:text-white"
            >
              Back to Public Site
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center space-y-4 px-4 py-12">
        {!dbReady ? (
          <div
            role="status"
            className="rounded-lg border border-amber-300 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs leading-relaxed text-amber-950 dark:text-amber-200"
          >
            <p className="font-semibold">PostgreSQL database not yet connected</p>
            <p className="mt-1 text-amber-900 dark:text-amber-300">
              Configure <code className="font-mono font-semibold">DATABASE_URL</code> and apply
              migrations before creating accounts or signing in.
            </p>
          </div>
        ) : null}
        {children}
      </main>
    </div>
  );
}
