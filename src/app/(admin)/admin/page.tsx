import Link from 'next/link';
import { desc, sql } from 'drizzle-orm';
import { requireAdmin } from '@/lib/security/auth-guards';
import { getDbOrNull } from '@/services/database/client';
import { auditEvents, payments, users, dataBundles } from '@/services/database/schema';
import { getPaystackRuntimeConfig } from '@/services/payments/paystack-validator';
import { formatDateWAT, formatNairaFromKobo } from '@/lib/utils/currency';
import { StatMetric } from '@/components/ui/stat-metric';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { buttonClassName } from '@/components/ui/button';
import { ArrowRight, Database, Layers, Network, Package, Shield, Users, Wallet } from 'lucide-react';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Admin Control Center',
};

export default async function AdminOverviewPage() {
  await requireAdmin();
  const db = getDbOrNull();
  const paystack = getPaystackRuntimeConfig();

  let userCount = 0;
  let successfulFundingKobo = 0;
  let paymentCount = 0;
  let networkCount = 4;
  let bundleCount = 0;
  let recentAudit: Array<{
    id: string;
    actorRole: string;
    action: string;
    resourceType: string;
    resourceId: string;
    createdAt: Date;
  }> = [];

  if (db) {
    const [uCount] = await db.select({ total: sql<string>`COUNT(*)` }).from(users);
    userCount = Number(uCount?.total ?? 0);

    const [pStats] = await db
      .select({
        totalCount: sql<string>`COUNT(*)`,
        successfulKobo: sql<string>`COALESCE(SUM(CASE WHEN ${payments.status} = 'SUCCESSFUL' THEN ${payments.amountKobo} ELSE 0 END), 0)`,
      })
      .from(payments);

    paymentCount = Number(pStats?.totalCount ?? 0);
    successfulFundingKobo = Number(pStats?.successfulKobo ?? 0);

    const [bStats] = await db.select({ total: sql<string>`COUNT(*)` }).from(dataBundles);
    bundleCount = Number(bStats?.total ?? 0);

    recentAudit = await db
      .select({
        id: auditEvents.id,
        actorRole: auditEvents.actorRole,
        action: auditEvents.action,
        resourceType: auditEvents.resourceType,
        resourceId: auditEvents.resourceId,
        createdAt: auditEvents.createdAt,
      })
      .from(auditEvents)
      .orderBy(desc(auditEvents.createdAt))
      .limit(15);
  }

  return (
    <div className="space-y-8">
      {/* 1. Admin KPI Grid Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatMetric
          label="Registered Accounts"
          value={String(userCount)}
          caption={db ? 'Live in PostgreSQL public.users' : 'PostgreSQL unconfigured'}
        />
        <StatMetric
          label="Verified Wallet Deposits"
          value={formatNairaFromKobo(successfulFundingKobo)}
          caption={`${paymentCount} total payment attempts`}
        />
        <StatMetric
          label="Active Networks"
          value={`${networkCount} Operators`}
          caption="MTN, Airtel, Glo, 9mobile"
        />
        <StatMetric
          label="Published Data SKUs"
          value={`${bundleCount} Bundles`}
          caption="Dynamic retail & wholesale pricing"
        />
      </div>

      {/* 2. Admin Operational Control Grid Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <Link
          href="/admin/networks"
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 shadow-xs transition-all hover:border-[#287BFF]/50 hover:shadow-md"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#287BFF]/10 text-[#287BFF]">
            <Network className="h-5 w-5" />
          </div>
          <div className="mt-4">
            <h3 className="font-semibold text-sm text-[#101D3A] dark:text-white">Networks</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Maintenance &amp; status</p>
          </div>
        </Link>

        <Link
          href="/admin/bundles"
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 shadow-xs transition-all hover:border-[#287BFF]/50 hover:shadow-md"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <Package className="h-5 w-5" />
          </div>
          <div className="mt-4">
            <h3 className="font-semibold text-sm text-[#101D3A] dark:text-white">Data Bundles</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Catalogue &amp; pricing</p>
          </div>
        </Link>

        <Link
          href="/admin/suppliers"
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 shadow-xs transition-all hover:border-[#287BFF]/50 hover:shadow-md"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400">
            <Database className="h-5 w-5" />
          </div>
          <div className="mt-4">
            <h3 className="font-semibold text-sm text-[#101D3A] dark:text-white">Supplier Mappings</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Product routing</p>
          </div>
        </Link>

        <Link
          href="/admin/payments"
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 shadow-xs transition-all hover:border-[#16A36A]/50 hover:shadow-md"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#16A36A]/10 text-[#16A36A]">
            <Wallet className="h-5 w-5" />
          </div>
          <div className="mt-4">
            <h3 className="font-semibold text-sm text-[#101D3A] dark:text-white">Payment Monitor</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Ledger &amp; Paystack</p>
          </div>
        </Link>
      </div>

      {/* 3. Audit Event Stream */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Audit Event Stream</CardTitle>
            <CardDescription>
              Immutable authentication, financial ledger, and governance events in PostgreSQL.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/admin/payments"
              className={buttonClassName({ variant: 'primary', size: 'sm' })}
            >
              Financial Monitor
            </Link>
            <Link
              href="/admin/settings"
              className={buttonClassName({ variant: 'outline', size: 'sm' })}
            >
              Platform Settings
            </Link>
          </div>
        </CardHeader>
        <CardContent>
          {!db ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-6 text-center text-sm text-slate-600 dark:text-slate-400">
              PostgreSQL is not configured in this environment.
            </div>
          ) : recentAudit.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-6 text-center text-sm text-slate-600 dark:text-slate-400">
              No audit events recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-3">Actor Role</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Resource</th>
                    <th className="px-4 py-3">Timestamp (WAT)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 bg-white dark:bg-[#101D3A]">
                  {recentAudit.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="px-4 py-3 font-mono text-xs text-[#101D3A] dark:text-white">
                        {row.actorRole}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-medium text-[#101D3A] dark:text-white">
                        {row.action}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-400">
                        {row.resourceType}:{row.resourceId.slice(0, 12)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                        {formatDateWAT(row.createdAt.toISOString())}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
