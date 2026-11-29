import type { ReactNode } from 'react';
import {
  PublicHeader,
  type PublicHeaderSessionSummary,
} from '@/components/navigation/public-header';
import { PublicFooter } from '@/components/navigation/public-footer';
import { MobileBottomNav, type MobileNavRole } from '@/components/navigation/mobile-bottom-nav';

export function PublicShell({
  children,
  sessionRole = 'GUEST',
  sessionSummary = null,
}: {
  children: ReactNode;
  sessionRole?: MobileNavRole;
  sessionSummary?: PublicHeaderSessionSummary | null;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-canvas)] text-[var(--color-ink-primary)] dark:bg-[#091024] dark:text-slate-100 transition-colors duration-150">
      <PublicHeader sessionSummary={sessionSummary} />
      <main className="flex-1">{children}</main>
      <PublicFooter />
      <MobileBottomNav role={sessionRole} />
    </div>
  );
}
