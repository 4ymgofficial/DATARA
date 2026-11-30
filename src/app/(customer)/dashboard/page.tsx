import Link from 'next/link';
import { and, desc, eq, sql } from 'drizzle-orm';
import {
  ArrowRight,
  Bell,
  Building2,
  Gift,
  History,
  LifeBuoy,
  Phone,
  Plus,
  Smartphone,
  Wallet,
  Zap,
} from 'lucide-react';
import { requireCustomer } from '@/lib/security/auth-guards';
import { getDbOrNull, isDatabaseConfigured } from '@/services/database/client';
import { notifications, orders, referrals } from '@/services/database/schema';
import { getCustomerWalletSummary } from '@/services/wallet/ledger-service';
import { formatDateWAT, formatNairaFromKobo } from '@/lib/utils/currency';
import { PageHeader } from '@/components/ui/page-header';
import { StatMetric } from '@/components/ui/stat-metric';
import { StatusIndicator, type StatusTone } from '@/components/ui/status-badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/data-states';
import { buttonClassName } from '@/components/ui/button';
import { NetworkLogo } from '@/components/ui/network-logo';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Customer Home',
};

function getFirstName(name: string): string {
  const first = name.trim().split(/\s+/)[0];
  return first || 'Customer';
}

function paymentTone(status: string): StatusTone {
  switch (status) {
    case 'SUCCESSFUL':
    case 'COMPLETED':
      return 'success';
    case 'FAILED':
    case 'REVERSED':
    case 'REFUNDED':
      return 'error';
    case 'INITIALIZED':
    case 'PENDING':
    case 'PROCESSING':
    case 'UNKNOWN':
    case 'ABANDONED':
      return 'warning';
    default:
      return 'neutral';
  }
}

export default async function CustomerOverviewPage() {
  const ctx = await requireCustomer();
  const dbReady = isDatabaseConfigured();
  const db = getDbOrNull();

  const summary = dbReady ? await getCustomerWalletSummary(ctx.userId, { limit: 6 }) : null;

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
  let totalOrdersCount = 0;
  let unreadNotificationsCount = 0;
  let referralCount = 0;

  if (db) {
    try {
      const [orderRows, orderCountRows, notifRows, referralRows] = await Promise.all([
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
          .where(eq(orders.buyerUserId, ctx.userId))
          .orderBy(desc(orders.createdAt))
          .limit(6),
        db
          .select({ total: sql<string>`COUNT(*)` })
          .from(orders)
          .where(eq(orders.buyerUserId, ctx.userId)),
        db
          .select({ total: sql<string>`COUNT(*)` })
          .from(notifications)
          .where(and(eq(notifications.userId, ctx.userId), eq(notifications.isRead, false))),
        db
          .select({ total: sql<string>`COUNT(*)` })
          .from(referrals)
          .where(eq(referrals.referrerUserId, ctx.userId)),
      ]);

      recentOrders = orderRows;
      totalOrdersCount = Number(orderCountRows[0]?.total ?? 0);
      unreadNotificationsCount = Number(notifRows[0]?.total ?? 0);
      referralCount = Number(referralRows[0]?.total ?? 0);
    } catch {
      recentOrders = [];
    }
  }

  const quickServices = [
    {
      label: 'Buy Data',
      caption: 'MTN, Airtel, Glo & 9mobile',
      href: '/dashboard/buy-data',
      icon: Smartphone,
    },
    {
      label: 'Airtime VTU',
      caption: 'Instant direct top-ups',
      href: '/dashboard/airtime',
      icon: Phone,
    },
    {
      label: 'Bills & TV',
      caption: 'Electricity & Cable TV',
      href: '/dashboard/bills',
      icon: Zap,
    },
    {
      label: 'Gift & Gaming',
      caption: 'Store cards & vouchers',
      href: '/dashboard/digital-products',
      icon: Gift,
    },
    {
      label: 'Business & Bulk',
      caption: 'Team batch ordering',
      href: '/dashboard/business',
      icon: Building2,
    },
    {
      label: 'Transactions',
      caption: 'Orders & wallet ledger',
      href: '/dashboard/transactions',
      icon: History,
    },
  ] as const;

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Customer Workspace"
        title={`Welcome back, ${getFirstName(ctx.name)}`}
        description="Manage your NGN wallet, purchase digital services, and track all orders from one account."
        actions={
          <>
            <Link
              href="/dashboard/wallet"
              className={buttonClassName({ variant: 'outline', size: 'md' })}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Fund Wallet</span>
            </Link>
            <Link
              href="/dashboard/buy-data"
              className={buttonClassName({ variant: 'primary', size: 'md' })}
            >
              <span>Buy Data</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </>
        }
      />

      {/* 1. Wallet & Account Summary Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatMetric
          accent="navy"
          label="Available Wallet Balance"
          value={formatNairaFromKobo(summary?.wallet.availableBalanceKobo ?? 0)}
          caption={dbReady ? 'Derived from double-entry NGN ledger' : 'PostgreSQL unconfigured'}
          icon={<Wallet className="h-4 w-4" aria-hidden="true" />}
          href="/dashboard/wallet"
        />
        <StatMetric
          label="Pending Deposits"
          value={formatNairaFromKobo(summary?.totals.pendingPaymentsKobo ?? 0)}
          caption="Awaiting Paystack confirmation"
          href="/dashboard/wallet"
        />
        <StatMetric
          label="Lifetime Wallet Funding"
          value={formatNairaFromKobo(summary?.totals.completedFundingKobo ?? 0)}
          caption="Verified Naira deposits"
          href="/dashboard/transactions"
        />
        <StatMetric
          label="Total Orders Placed"
          value={String(totalOrdersCount)}
          caption="All services across your account"
          href="/dashboard/transactions"
        />
      </div>

      {/* 2. Quick Service Shortcuts */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-[#101D3A] dark:text-white">
            Quick Services
          </h2>
          <Link
            href="/dashboard/buy-data"
            className="text-xs font-semibold text-[#287BFF] hover:underline"
          >
            Browse full catalogue
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {quickServices.map((svc) => {
            const Icon = svc.icon;
            return (
              <Link
                key={svc.href}
                href={svc.href}
                className="group flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 shadow-[0_1px_2px_0_rgba(16,29,58,0.04)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#287BFF]/50 hover:shadow-md"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E8F0FF] dark:bg-[#172F62] text-[#287BFF] dark:text-[#60A5FA] transition-colors group-hover:bg-[#287BFF] group-hover:text-white">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="mt-3.5">
                  <h3 className="text-sm font-semibold text-[#101D3A] dark:text-white">
                    {svc.label}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {svc.caption}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      {/* 3. Main Activity & Side Account Column */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Recent Orders & Payments */}
        <div className="space-y-6 lg:col-span-8">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Recent Orders</CardTitle>
                <CardDescription>
                  Latest mobile data, airtime, bills, and digital product purchases.
                </CardDescription>
              </div>
              <Link
                href="/dashboard/transactions"
                className={buttonClassName({ variant: 'outline', size: 'sm' })}
              >
                View History
              </Link>
            </CardHeader>
            <CardContent>
              {!dbReady ? (
                <EmptyState
                  title="Database unavailable"
                  description="Configure DATABASE_URL to inspect live customer orders."
                />
              ) : recentOrders.length === 0 ? (
                <EmptyState
                  title="No orders placed yet"
                  description="Your data bundles, airtime top-ups, and utility payments will appear here once submitted."
                  actionLabel="Buy First Data Bundle"
                  actionHref="/dashboard/buy-data"
                />
              ) : (
                <div>
                  <div className="space-y-2.5 sm:hidden">
                    {recentOrders.map((order) => (
                      <div
                        key={order.id}
                        className="flex flex-col gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-3.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#101D3A] dark:text-white truncate">
                            {order.productName || order.serviceCategory}
                          </span>
                          <StatusIndicator tone={paymentTone(order.status)} label={order.status} />
                        </div>
                        <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                          <span>
                            {order.recipientPhone} · {formatDateWAT(order.createdAt.toISOString())}
                          </span>
                          <span className="font-mono font-semibold text-[#101D3A] dark:text-white tabular-nums">
                            {formatNairaFromKobo(order.unitPriceKobo)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden sm:block overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <tr>
                          <th className="px-4 py-3">Service / Product</th>
                          <th className="px-4 py-3">Recipient</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Date (WAT)</th>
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
                              <div className="font-medium text-[#101D3A] dark:text-white text-xs">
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
                              <StatusIndicator tone={paymentTone(order.status)} label={order.status} />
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
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Recent Wallet Deposits</CardTitle>
                <CardDescription>
                  Paystack funding attempts and confirmed Naira wallet credits.
                </CardDescription>
              </div>
              <Link
                href="/dashboard/wallet"
                className={buttonClassName({ variant: 'primary', size: 'sm' })}
              >
                Manage Wallet
              </Link>
            </CardHeader>
            <CardContent>
              {!dbReady ? (
                <EmptyState
                  title="PostgreSQL unconfigured"
                  description="Configure DATABASE_URL to inspect wallet deposits."
                />
              ) : !summary || summary.recentPayments.length === 0 ? (
                <EmptyState
                  title="No wallet deposits yet"
                  description="Fund your NGN wallet via Paystack to start purchasing data, airtime, and utility bills."
                  actionLabel="Fund Wallet Now"
                  actionHref="/dashboard/wallet"
                />
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="px-4 py-3">Reference</th>
                        <th className="px-4 py-3">Channel</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                      {summary.recentPayments.map((p) => (
                        <tr
                          key={p.id}
                          className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="px-4 py-3 font-mono text-xs text-[#101D3A] dark:text-white">
                            {p.reference}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                            {p.channel} ({p.paymentMode})
                          </td>
                          <td className="px-4 py-3">
                            <StatusIndicator tone={paymentTone(p.status)} label={p.status} />
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-[#101D3A] dark:text-white tabular-nums">
                            {formatNairaFromKobo(p.amountKobo)}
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

        {/* Right Utility Rail */}
        <div className="space-y-6 lg:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle>Network Quick-Jump</CardTitle>
              <CardDescription>Open mobile data plans by carrier.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-2.5">
              {(['MTN', 'AIRTEL', 'GLO', '9MOBILE'] as const).map((net) => (
                <Link
                  key={net}
                  href={`/dashboard/buy-data?network=${net}`}
                  className="group flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-2.5 transition-colors hover:border-[#287BFF]/50 hover:bg-white dark:hover:bg-slate-800"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <NetworkLogo network={net} size="sm" variant="icon" />
                    <span className="text-xs font-semibold text-[#101D3A] dark:text-white truncate">
                      {net === '9MOBILE' ? '9mobile' : net}
                    </span>
                  </div>
                  <ArrowRight className="h-3 w-3 shrink-0 text-slate-400 group-hover:text-[#287BFF]" />
                </Link>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Account &amp; Alerts</CardTitle>
              <CardDescription>Profile status, notifications, and support.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3 space-y-1">
                <p className="font-semibold text-[#101D3A] dark:text-white">{ctx.name}</p>
                <p className="text-slate-500 dark:text-slate-400 truncate">{ctx.email}</p>
              </div>

              <Link
                href="/dashboard/notifications"
                className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 p-3 transition-colors hover:border-[#287BFF]/50"
              >
                <span className="inline-flex items-center gap-2 font-medium text-[#101D3A] dark:text-white">
                  <Bell className="h-4 w-4 text-[#287BFF]" aria-hidden="true" />
                  Unread Notifications
                </span>
                <span className="font-mono font-semibold text-[#287BFF] tabular-nums">
                  {unreadNotificationsCount}
                </span>
              </Link>

              <Link
                href="/dashboard/referrals"
                className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 p-3 transition-colors hover:border-[#287BFF]/50"
              >
                <span className="inline-flex items-center gap-2 font-medium text-[#101D3A] dark:text-white">
                  <Gift className="h-4 w-4 text-[#287BFF]" aria-hidden="true" />
                  Active Referrals
                </span>
                <span className="font-mono font-semibold text-[#101D3A] dark:text-white tabular-nums">
                  {referralCount}
                </span>
              </Link>

              <Link
                href="/dashboard/support"
                className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 p-3 transition-colors hover:border-[#287BFF]/50"
              >
                <span className="inline-flex items-center gap-2 font-medium text-[#101D3A] dark:text-white">
                  <LifeBuoy className="h-4 w-4 text-[#287BFF]" aria-hidden="true" />
                  Support &amp; Disputes
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
