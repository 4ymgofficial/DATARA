import type { ReactNode } from 'react';
import { CUSTOMER_NAV_ITEMS } from '@/config/navigation';
import { requireCustomer } from '@/lib/security/auth-guards';
import { DashboardShell } from '@/components/layout/dashboard-shell';

export const dynamic = 'force-dynamic';

export default async function CustomerLayout({ children }: { children: ReactNode }) {
  const ctx = await requireCustomer();

  return (
    <DashboardShell
      variant="customer"
      portalTitle="Customer Portal"
      navItems={CUSTOMER_NAV_ITEMS}
      userDisplayName={ctx.name}
      userEmail={ctx.email}
      primaryAction={{ label: 'Buy Data', href: '/dashboard/buy-data' }}
    >
      {children}
    </DashboardShell>
  );
}
