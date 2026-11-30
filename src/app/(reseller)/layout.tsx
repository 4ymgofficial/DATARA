import type { ReactNode } from 'react';
import { RESELLER_NAV_ITEMS } from '@/config/navigation';
import { requireReseller } from '@/lib/security/auth-guards';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusIndicator } from '@/components/ui/status-badge';

export const dynamic = 'force-dynamic';

export default async function ResellerLayout({ children }: { children: ReactNode }) {
  const ctx = await requireReseller();

  if (ctx.resellerApprovalStatus !== 'APPROVED') {
    return (
      <DashboardShell
        variant="reseller"
        portalTitle="Reseller Portal"
        navItems={RESELLER_NAV_ITEMS}
        userDisplayName={ctx.name}
        userEmail={ctx.email}
      >
        <Card className="max-w-2xl">
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <CardTitle>Reseller Privileges Pending Administrator Approval</CardTitle>
              <StatusIndicator
                tone={ctx.resellerApprovalStatus === 'SUSPENDED' ? 'error' : 'warning'}
                label={ctx.resellerApprovalStatus ?? 'PENDING'}
              />
            </div>
            <CardDescription>
              Your reseller account cannot access wholesale pricing or downstream buyer operations
              until an authorized platform administrator approves your reseller profile.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-slate-600 dark:text-slate-300">
            Status: <span className="font-mono font-semibold text-[#101D3A] dark:text-white">{ctx.resellerApprovalStatus}</span>
          </CardContent>
        </Card>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell
      variant="reseller"
      portalTitle="Reseller Portal"
      navItems={RESELLER_NAV_ITEMS}
      userDisplayName={ctx.name}
      userEmail={ctx.email}
      primaryAction={{ label: 'Wholesale Order', href: '/reseller/buy-data' }}
    >
      {children}
    </DashboardShell>
  );
}
