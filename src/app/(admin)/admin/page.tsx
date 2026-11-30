import Link from 'next/link';
import { desc, eq, sql } from 'drizzle-orm';
import {
  Activity,
  ArrowRight,
  Building2,
  CreditCard,
  Database,
  Gift,
  Layers,
  LifeBuoy,
  Network,
  Package,
  Settings,
  ShoppingBag,
  Users,
} from 'lucide-react';
import { requireAdmin } from '@/lib/security/auth-guards';
import { getDbOrNull } from '@/services/database/client';
import {
  auditEvents,
  dataBundles,
  orders,
  payments,
  resellerProfiles,
  suppliers,
  supportTickets,
  users,
} from '@/services/database/schema';
import { getPaystackRuntimeConfig } from '@/services/payments/paystack-validator';
import { formatDateWAT, formatNairaFromKobo } from '@/lib/utils/currency';
import { PageHeader } from '@/components/ui/page-header';
import { StatMetric } from '@/components/ui/stat-metric';
import { StatusIndicator, type StatusTone } from '@/components/ui/status-badge';
import { EmptyState } from '@/components/ui/data-states';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { buttonClassName } from '@/components/ui/button';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Admin Control Center',
};

function orderTone(status: string): StatusTone {
  switch (status) {
    case 'COMPLETED':
      return 'success';
    case 'FAILED':
    case 'REFUNDED':
      return 'error';
    case 'PROCESSING':
    case 'UNKNOWN':
    case 'PENDING':
      return 'warning';
    default:
      return 'neutral';
  }
}

export default async function AdminOverviewPage() {
  await requireAdmin();
  const db = getDbOrNull();
  const paystack = getPaystackRuntimeConfig();

  let customerCount = 0;
  let resellerCount = 0;
  let pendingResellerCount = 0;
  let successfulFundingKobo = 0;
  let paymentCount = 0;
  let totalOrdersCount = 0;
  let completedOrdersCount = 0;
  let reviewOrdersCount = 0;
  let bundleCount = 0;
  let activeSupplierCount = 0;
  let totalSupplierCount = 0;
  let openTicketsCount = 0;

  let recentOrders: Array<{
    id: string;
    reference: string;
    serviceCategory: string;
    productName: string | null;
    recipientPhone: string;
    unitPriceKobo: number;
    status: string;
    createdAt: Date;
  }> = [];

  let recentAudit: Array<{
    id: string;
    actorRole: string;
    action: string;
    resourceType: string;
    resourceId: string;
    createdAt: Date;
  }> = [];

  if (db) {
    const [
      userCounts,
      pendingResellers,
      pStats,
      oStats,
      bStats,
      sStats,
      tStats,
      latestOrders,
      latestAudit,
    ] = await Promise.all([
      db
        .select({
          customers: sql<string>`COALESCE(SUM(CASE WHEN ${users.role} = 'CUSTOMER' THEN 1 ELSE 0 END), 0)`,
          resellers: sql<string>`COALESCE(SUM(CASE WHEN ${users.role} = 'RESELLER' THEN 1 ELSE 0 END), 0)`,
        })
        .from(users),
      db
        .select({ total: sql<string>`COUNT(*)` })
        .from(resellerProfiles)
        .where(eq(resellerProfiles.approvalStatus, 'PENDING')),
      db
        .select({
          totalCount: sql<string>`COUNT(*)`,
          successfulKobo: sql<string>`COALESCE(SUM(CASE WHEN ${payments.status} = 'SUCCESSFUL' THEN ${payments.amountKobo} ELSE 0 END), 0)`,
        })
        .from(payments),
      db
        .select({
          totalCount: sql<string>`COUNT(*)`,
          completedCount: sql<string>`COALESCE(SUM(CASE WHEN ${orders.status} = 'COMPLETED' THEN 1 ELSE 0 END), 0)`,
          reviewCount: sql<string>`COALESCE(SUM(CASE WHEN ${orders.status} IN ('UNKNOWN', 'PROCESSING') THEN 1 ELSE 0 END), 0)`,
        })
        .from(orders),
      db.select({ total: sql<string>`COUNT(*)` }).from(dataBundles),
      db
        .select({
          totalCount: sql<string>`COUNT(*)`,
          activeCount: sql<string>`COALESCE(SUM(CASE WHEN ${suppliers.isActive} = true AND ${suppliers.isSuspended} = false THEN 1 ELSE 0 END), 0)`,
        })
        .from(suppliers),
      db
        .select({ total: sql<string>`COUNT(*)` })
        .from(supportTickets)
        .where(sql`${supportTickets.status} IN ('OPEN', 'IN_PROGRESS')`),
      db
        .select({
          id: orders.id,
          reference: orders.reference,
          serviceCategory: orders.serviceCategory,
          productName: orders.productName,
          recipientPhone: orders.recipientPhone,
          unitPriceKobo: orders.unitPriceKobo,
          status: orders.status,
          createdAt: orders.createdAt,
        })
        .from(orders)
        .orderBy(desc(orders.createdAt))
        .limit(6),
      db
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
        .limit(10),
    ]);

    customerCount = Number(userCounts[0]?.customers ?? 0);
    resellerCount = Number(userCounts[0]?.resellers ?? 0);
    pendingResellerCount = Number(pendingResellers[0]?.total ?? 0);
    paymentCount = Number(pStats[0]?.totalCount ?? 0);
    successfulFundingKobo = Number(pStats[0]?.successfulKobo ?? 0);
    totalOrdersCount = Number(oStats[0]?.totalCount ?? 0);
    completedOrdersCount = Number(oStats[0]?.completedCount ?? 0);
    reviewOrdersCount = Number(oStats[0]?.reviewCount ?? 0);
    bundleCount = Number(bStats[0]?.total ?? 0);
    totalSupplierCount = Number(sStats[0]?.totalCount ?? 0);
    activeSupplierCount = Number(sStats[0]?.activeCount ?? 0);
    openTicketsCount = Number(tStats[0]?.total ?? 0);
    recentOrders = latestOrders;
    recentAudit = latestAudit;
  }

  const quickOperations = [
    { label: 'Customers', caption: `${customerCount} accounts`, href: '/admin/users', icon: Users },
    { label: 'Resellers', caption: `${pendingResellerCount} pending approval`, href: '/admin/resellers', icon: Building2 },
    { label: 'Orders Queue', caption: `${reviewOrdersCount} needing attention`, href: '/admin/orders', icon: ShoppingBag },
    { label: 'Suppliers', caption: `${activeSupplierCount}/${totalSupplierCount} active`, href: '/admin/suppliers', icon: Database },
    { label: 'Data Bundles', caption: `${bundleCount} published SKUs`, href: '/admin/bundles', icon: Package },
    { label: 'Digital Services', caption: 'Bills, Airtime, Vouchers', href: '/admin/services', icon: Layers },
    { label: 'Networks', caption: 'MTN, Airtel, Glo, 9mobile', href: '/admin/networks', icon: Network },
    { label: 'Support Inbox', caption: `${openTicketsCount} open tickets`, href: '/admin/support', icon: LifeBuoy },
  ] as const;

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Platform Operations Console"
        title="System Overview & Operational Controls"
        description="Monitor accounts, Paystack settlements, supplier routing, orders, and immutable PostgreSQL audit events."
        meta={
          <StatusIndicator
            tone={db ? 'success' : 'warning'}
            label={db ? `PostgreSQL Connected · Paystack ${paystack.paymentMode.toUpperCase()}` : 'Database Unconfigured'}
          />
        }
        actions={
          <>
            <Link
              href="/admin/orders"
              className={buttonClassName({ variant: 'outline', size: 'md' })}
            >
              Orders Queue
            </Link>
            <Link
              href="/admin/bundles"
              className={buttonClassName({ variant: 'primary', size: 'md' })}
            >
              <span>Manage Catalogue</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </>
        }
      />

      {/* 1. Primary Operational KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatMetric
          accent="navy"
          label="Verified Wallet Deposits"
          value={formatNairaFromKobo(successfulFundingKobo)}
          caption={`${paymentCount} total payment attempts`}
          icon={<CreditCard className="h-4 w-4" aria-hidden="true" />}
          href="/admin/payments"
        />
        <StatMetric
          label="Registered Users"
          value={String(customerCount + resellerCount)}
          caption={`${customerCount} customers · ${resellerCount} resellers`}
          href="/admin/users"
        />
        <StatMetric
          label="Total Platform Orders"
          value={String(totalOrdersCount)}
          caption={`${completedOrdersCount} completed · ${reviewOrdersCount} pending/unknown`}
          href="/admin/orders"
        />
        <StatMetric
          label="Support & Approvals"
          value={`${openTicketsCount} / ${pendingResellerCount}`}
          caption="Open tickets / Pending resellers"
          href="/admin/support"
        />
      </div>

      {/* 2. Operational Modules Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {quickOperations.map((op) => {
          const Icon = op.icon;
          return (
            <Link
              key={op.href}
              href={op.href}
              className="group flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 shadow-[0_1px_2px_0_rgba(16,29,58,0.04)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#287BFF]/50 hover:shadow-md"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E8F0FF] dark:bg-[#172F62] text-[#287BFF] dark:text-[#60A5FA] transition-colors group-hover:bg-[#287BFF] group-hover:text-white">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="mt-3.5">
                <h3 className="text-sm font-semibold text-[#101D3A] dark:text-white">{op.label}</h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{op.caption}</p>
              </div>
            </Link>
          );
        })}
      </div>

      {/* 3. Recent Orders & System Health Split */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Recent Platform Orders</CardTitle>
                <CardDescription>
                  Latest customer and reseller purchases across all service categories.
                </CardDescription>
              </div>
              <Link
                href="/admin/orders"
                className={buttonClassName({ variant: 'outline', size: 'sm' })}
              >
                Manage All Orders
              </Link>
            </CardHeader>
            <CardContent>
              {!db ? (
                <EmptyState
                  title="Database unconfigured"
                  description="Configure DATABASE_URL to inspect live platform orders."
                />
              ) : recentOrders.length === 0 ? (
                <EmptyState
                  title="No orders recorded yet"
                  description="Customer and reseller orders will appear here in real time once transactions begin."
                />
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="px-4 py-3">Order</th>
                        <th className="px-4 py-3">Recipient</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Time (WAT)</th>
                        <th className="px-4 py-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                      {recentOrders.map((order) => (
                        <tr
                          key={order.id}
                          className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="px-4 py-3">
                            <div className="font-medium text-xs text-[#101D3A] dark:text-white">
                              {order.productName || order.serviceCategory}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {order.reference}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                            {order.recipientPhone}
                          </td>
                          <td className="px-4 py-3">
                            <StatusIndicator tone={orderTone(order.status)} label={order.status} />
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                            {formatDateWAT(order.createdAt.toISOString())}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-[#101D3A] dark:text-white tabular-nums">
                            {formatNairaFromKobo(order.unitPriceKobo)}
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

        {/* Right Operations & Governance Rail */}
        <div className="space-y-6 lg:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#287BFF]" aria-hidden="true" />
                <span>System &amp; Supplier Health</span>
              </CardTitle>
              <CardDescription>Live configuration and operational shortcuts.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                <span className="text-slate-600 dark:text-slate-300">Active Suppliers</span>
                <span className="font-mono font-semibold text-[#101D3A] dark:text-white tabular-nums">
                  {activeSupplierCount} / {totalSupplierCount}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                <span className="text-slate-600 dark:text-slate-300">Paystack Runtime</span>
                <StatusIndicator
                  tone={paystack.isConfigured ? 'success' : 'warning'}
                  label={paystack.paymentMode.toUpperCase()}
                />
              </div>

              <div className="grid gap-2 pt-1">
                <Link
                  href="/admin/business"
                  className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 p-3 transition-colors hover:border-[#287BFF]/50"
                >
                  <span className="inline-flex items-center gap-2 font-medium text-[#101D3A] dark:text-white">
                    <Building2 className="h-4 w-4 text-[#287BFF]" aria-hidden="true" />
                    Business Accounts
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                </Link>
                <Link
                  href="/admin/referrals"
                  className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 p-3 transition-colors hover:border-[#287BFF]/50"
                >
                  <span className="inline-flex items-center gap-2 font-medium text-[#101D3A] dark:text-white">
                    <Gift className="h-4 w-4 text-[#287BFF]" aria-hidden="true" />
                    Referral Campaigns
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                </Link>
                <Link
                  href="/admin/settings"
                  className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 p-3 transition-colors hover:border-[#287BFF]/50"
                >
                  <span className="inline-flex items-center gap-2 font-medium text-[#101D3A] dark:text-white">
                    <Settings className="h-4 w-4 text-[#287BFF]" aria-hidden="true" />
                    Platform Settings
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* 4. Audit Event Stream */}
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
              href="/admin/reports"
              className={buttonClassName({ variant: 'outline', size: 'sm' })}
            >
              Reports &amp; Exports
            </Link>
          </div>
        </CardHeader>
        <CardContent>
          {!db ? (
            <EmptyState
              title="PostgreSQL unconfigured"
              description="Configure DATABASE_URL to inspect immutable platform audit logs."
            />
          ) : recentAudit.length === 0 ? (
            <EmptyState
              title="No audit events recorded yet"
              description="Authentication, ledger, and administrative governance events will appear here."
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-3">Actor Role</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Resource</th>
                    <th className="px-4 py-3">Timestamp (WAT)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {recentAudit.map((row) => (
                    <tr
                      key={row.id}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                    >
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
