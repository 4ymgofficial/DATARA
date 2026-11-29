import type { ReactNode } from 'react';
import { ADMIN_NAV_ITEMS } from '@/config/navigation';
import { requireAdmin } from '@/lib/security/auth-guards';
import { DashboardShell } from '@/components/layout/dashboard-shell';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const ctx = await requireAdmin();

  return (
    <DashboardShell
      variant="admin"
      portalTitle="Admin Console"
      navItems={ADMIN_NAV_ITEMS}
      userDisplayName={ctx.name}
      userEmail={ctx.email}
      primaryAction={{ label: 'Manage Bundles', href: '/admin/bundles' }}
    >
      {children}
    </DashboardShell>
  );
}
