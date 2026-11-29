import { brandConfig } from '@/config/brand';
import { appConfig } from '@/config/app';
import { requireAdmin } from '@/lib/security/auth-guards';
import { checkDatabaseHealth } from '@/services/database/client';
import { isEmailDeliveryConfigured } from '@/services/email/transactional-email';
import { getPaystackRuntimeConfig } from '@/services/payments/paystack-validator';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusIndicator } from '@/components/ui/status-badge';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Settings — Admin',
};

export default async function AdminSettingsPage() {
  await requireAdmin();
  const dbHealth = await checkDatabaseHealth();
  const emailConfigured = isEmailDeliveryConfigured();
  const paystack = getPaystackRuntimeConfig();

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Brand &amp; Market Configuration</CardTitle>
          <CardDescription>
            Loaded from central configuration (<code className="font-mono">src/config/brand.ts</code>).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Working Codename</span>
            <span className="font-mono text-xs font-semibold text-[#101D3A]">{brandConfig.codename}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Configured Display Name</span>
            <span className="font-medium text-[#101D3A]">{brandConfig.name}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Primary Currency</span>
            <span className="font-mono text-xs text-[#101D3A]">
              {brandConfig.currency.code} ({brandConfig.currency.symbol}) · {brandConfig.currency.subunitName}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Target Timezone</span>
            <span className="font-mono text-xs text-[#101D3A]">{brandConfig.country.timezone}</span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Platform Environment Status</CardTitle>
          <CardDescription>
            Active Phase 04 infrastructure status and upcoming integration boundaries.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-slate-600">PostgreSQL Persistence</span>
            <StatusIndicator
              tone={dbHealth.reachable ? 'success' : 'warning'}
              label={dbHealth.reachable ? 'Connected' : dbHealth.configured ? 'Unreachable' : 'Not Configured'}
            />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Authentication &amp; RBAC</span>
            <StatusIndicator
              tone={appConfig.authEnabled ? 'success' : 'warning'}
              label={appConfig.authEnabled ? 'Active (Better Auth)' : 'Disabled'}
            />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Paystack Checkout</span>
            <StatusIndicator
              tone={paystack.isConfigured ? 'info' : 'warning'}
              label={paystack.isConfigured ? 'Test Mode Ready' : 'Test Keys Unconfigured'}
            />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Transactional Email</span>
            <StatusIndicator
              tone={emailConfigured ? 'success' : 'warning'}
              label={emailConfigured ? 'Configured' : 'Not Configured'}
            />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Catalogue &amp; Pricing Engine</span>
            <StatusIndicator
              tone={appConfig.catalogueLive ? 'success' : 'warning'}
              label={appConfig.catalogueLive ? 'Active (DB-Driven)' : 'Disabled'}
            />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Supplier Fulfilment</span>
            <StatusIndicator tone="warning" label={appConfig.fulfilmentLive ? 'Live' : 'Phase 05'} />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
