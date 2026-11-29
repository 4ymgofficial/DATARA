'use client';

import { useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import type { NavItem } from '@/config/navigation';
import { DashboardSidebar, type PortalVariant } from '@/components/navigation/dashboard-sidebar';
import { DashboardTopbar } from '@/components/navigation/dashboard-topbar';
import { MobileBottomNav } from '@/components/navigation/mobile-bottom-nav';
import { AccountRole } from '@/types/domain';

interface DashboardShellProps {
  variant: PortalVariant;
  portalTitle: string;
  navItems: readonly NavItem[];
  userDisplayName: string;
  userEmail: string;
  primaryAction?: {
    readonly label: string;
    readonly href: string;
  };
  children: ReactNode;
}

function mapVariantToRole(variant: PortalVariant): AccountRole {
  if (variant === 'admin') return AccountRole.ADMIN;
  if (variant === 'reseller') return AccountRole.RESELLER;
  return AccountRole.CUSTOMER;
}

export function DashboardShell({
  variant,
  portalTitle,
  navItems,
  userDisplayName,
  userEmail,
  primaryAction,
  children,
}: DashboardShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();

  const currentItem =
    navItems.find((item) => item.href === pathname) ??
    navItems.find((item) => pathname.startsWith(`${item.href}/`)) ??
    navItems[0];

  return (
    <div className="flex min-h-screen bg-[var(--color-canvas)] text-[var(--color-ink-primary)] dark:bg-[#091024] dark:text-slate-100 transition-colors duration-150">
      <DashboardSidebar
        variant={variant}
        portalTitle={portalTitle}
        items={navItems}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <DashboardTopbar
          variant={variant}
          portalLabel={portalTitle}
          sectionTitle={currentItem?.label ?? 'Overview'}
          userDisplayName={userDisplayName}
          userEmail={userEmail}
          primaryAction={primaryAction}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />

        <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 pb-24 md:pb-8 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>

      <MobileBottomNav role={mapVariantToRole(variant)} />
    </div>
  );
}
