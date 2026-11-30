import Link from 'next/link';
import { and, desc, eq, sql } from 'drizzle-orm';
import {
  ArrowRight,
  BarChart3,
  ExternalLink,
  Gift,
  Phone,
  ShieldCheck,
  Store,
  TrendingUp,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import { requireReseller } from '@/lib/security/auth-guards';
import { getDbOrNull, isDatabaseConfigured } from '@/services/database/client';
import {
  orders,
  resellerCommissions,
  resellerStorefronts,
} from '@/services/database/schema';
import {
  getApprovedResellerCatalogue,
  getPublicOrCustomerCatalogue,
} from '@/services/catalogue/catalogue-service';
import { getCustomerWalletSummary } from '@/services/wallet/ledger-service';
import { formatDataAllowance, formatDateWAT, formatNairaFromKobo } from '@/lib/utils/currency';
import { PageHeader } from '@/components/ui/page-header';
import { StatMetric } from '@/components/ui/stat-metric';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusIndicator, type StatusTone } from '@/components/ui/status-badge';
import { EmptyState } from '@/components/ui/data-states';
import { buttonClassName } from '@/components/ui/button';
import { NetworkLogo } from '@/components/ui/network-logo';
import { CopyStoreLinkButton } from '@/components/reseller/copy-store-link-button';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Reseller Home',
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

export default async function ResellerOverviewPage() {
  const ctx = await requireReseller();
  const dbReady = isDatabaseConfigured();
  const db = getDbOrNull();
  const isApproved = ctx.resellerApprovalStatus === 'APPROVED';

  const walletSummary = dbReady ? await getCustomerWalletSummary(ctx.userId, { limit: 5 }) : null;

  let totalOrdersCount = 0;
  let totalVolumeKobo = 0;
  let totalCommissionsKobo = 0;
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
  let storefront: { slug: string; storeName: string; isPublished: boolean } | null = null;

  if (db) {
    try {
      const [orderStats, commissionStats, latestOrders, storeRows] = await Promise.all([
        db
          .select({
            count: sql<string>`COUNT(*)`,
            volume: sql<string>`COALESCE(SUM(CASE WHEN ${orders.status} = 'COMPLETED' THEN ${orders.unitPriceKobo} ELSE 0 END), 0)`,
          })
          .from(orders)
          .where(eq(orders.buyerUserId, ctx.userId)),
        db
          .select({
            totalKobo: sql<string>`COALESCE(SUM(${resellerCommissions.commissionKobo}), 0)`,
          })
          .from(resellerCommissions)
          .where(eq(resellerCommissions.resellerUserId, ctx.userId)),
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
          .limit(5),
        db
          .select({
            slug: resellerStorefronts.slug,
            storeName: resellerStorefronts.storeName,
            isPublished: resellerStorefronts.isPublished,
          })
          .from(resellerStorefronts)
          .where(eq(resellerStorefronts.resellerUserId, ctx.userId))
          .limit(1),
      ]);

      totalOrdersCount = Number(orderStats[0]?.count ?? 0);
      totalVolumeKobo = Number(orderStats[0]?.volume ?? 0);
      totalCommissionsKobo = Number(commissionStats[0]?.totalKobo ?? 0);
      recentOrders = latestOrders;
      storefront = storeRows[0] ?? null;
    } catch {
      recentOrders = [];
    }
  }

  const [retailCatalogue, wholesaleCatalogue] =
    dbReady && isApproved
      ? await Promise.all([
          getPublicOrCustomerCatalogue({
            page: 1,
            pageSize: 12,
            network: 'ALL',
            category: 'ALL',
            featured: 'ALL',
            q: '',
          }),
          getApprovedResellerCatalogue(ctx, {
            page: 1,
            pageSize: 12,
            network: 'ALL',
            category: 'ALL',
            featured: 'ALL',
            q: '',
          }),
        ])
      : [null, null];

  const retailByBundleId = new Map(
    (retailCatalogue?.bundles ?? []).map((b) => [b.id, b.quote.finalPriceKobo]),
  );

  const comparisonRows = (wholesaleCatalogue?.bundles ?? []).map((bundle) => {
    const retailKobo = retailByBundleId.get(bundle.id) ?? bundle.quote.finalPriceKobo;
    const wholesaleKobo = bundle.quote.finalPriceKobo;
    const unitMarginKobo = Math.max(0, retailKobo - wholesaleKobo);
    return {
      id: bundle.id,
      networkCode: bundle.networkCode,
      name: bundle.name,
      category: bundle.category,
      allowanceMb: bundle.allowanceMb,
      validityLabel: bundle.validityLabel,
      retailKobo,
      wholesaleKobo,
      unitMarginKobo,
      available: bundle.quote.isPurchasablePreview,
    };
  });

  const businessActions = [
    { label: 'Wholesale Data', caption: 'All 4 networks', href: '/reseller/buy-data', icon: TrendingUp },
    { label: 'Wholesale Airtime', caption: 'Discounted VTU', href: '/reseller/airtime', icon: Phone },
    { label: 'Bills & TV', caption: 'DisCos & bouquets', href: '/reseller/bills', icon: Zap },
    { label: 'Digital Vouchers', caption: 'Gift & Gaming', href: '/reseller/digital-products', icon: Gift },
    { label: 'Fund Wallet', caption: 'Paystack NGN deposit', href: '/reseller/wallet', icon: Wallet },
    { label: 'Audit Ledger', caption: 'Orders & settlements', href: '/reseller/transactions', icon: ShieldCheck },
  ] as const;

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Reseller Business Workspace"
        title="Wholesale Operations & Earnings"
        description="Manage your NGN wholesale balance, storefront distribution, downstream buyers, and live unit margins."
        meta={
          <StatusIndicator
            tone={isApproved ? 'success' : ctx.resellerApprovalStatus === 'SUSPENDED' ? 'error' : 'warning'}
            label={`${ctx.resellerTier ?? 'STANDARD'} · ${ctx.resellerApprovalStatus ?? 'PENDING'}`}
          />
        }
        actions={
          <>
            <Link
              href="/reseller/wallet"
              className={buttonClassName({ variant: 'outline', size: 'md' })}
            >
              Fund Wallet
            </Link>
            {isApproved ? (
              <Link
                href="/reseller/buy-data"
                className={buttonClassName({ variant: 'primary', size: 'md' })}
              >
                <span>New Wholesale Order</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : null}
          </>
        }
      />

      {/* 1. Reseller Business KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatMetric
          accent="navy"
          label="Reseller Wallet Balance"
          value={formatNairaFromKobo(walletSummary?.wallet.availableBalanceKobo ?? 0)}
          caption={dbReady ? 'Double-entry NGN ledger' : 'PostgreSQL unconfigured'}
          icon={<Wallet className="h-4 w-4" aria-hidden="true" />}
          href="/reseller/wallet"
        />
        <StatMetric
          label="Completed Sales Volume"
          value={formatNairaFromKobo(totalVolumeKobo)}
          caption={`${totalOrdersCount} wholesale orders placed`}
          href="/reseller/transactions"
        />
        <StatMetric
          label="Recorded Commissions"
          value={formatNairaFromKobo(totalCommissionsKobo)}
          caption="Verified margin & spread ledger"
          href="/reseller/earnings"
        />
        <StatMetric
          label="Active Wholesale SKUs"
          value={String(comparisonRows.filter((r) => r.available).length)}
          caption={isApproved ? `Tier: ${ctx.resellerTier ?? 'STANDARD'}` : 'Locked until approved'}
          href="/reseller/buy-data"
        />
      </div>

      {/* 2. Quick Business Actions */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {businessActions.map((act) => {
          const Icon = act.icon;
          return (
            <Link
              key={act.href}
              href={act.href}
              className="group flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 shadow-[0_1px_2px_0_rgba(16,29,58,0.04)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#287BFF]/50 hover:shadow-md"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E8F0FF] dark:bg-[#172F62] text-[#287BFF] dark:text-[#60A5FA] transition-colors group-hover:bg-[#287BFF] group-hover:text-white">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="mt-3.5">
                <h3 className="text-sm font-semibold text-[#101D3A] dark:text-white">{act.label}</h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{act.caption}</p>
              </div>
            </Link>
          );
        })}
      </div>

      {/* 3. Main Operations + Storefront/Tools Split */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Wholesale Rate & Margin Matrix */}
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Wholesale Rate &amp; Unit Margin Matrix</CardTitle>
                <CardDescription>
                  Live reseller pricing benchmarked against customer retail schedules.
                </CardDescription>
              </div>
              {isApproved ? (
                <Link
                  href="/reseller/buy-data"
                  className={buttonClassName({ variant: 'primary', size: 'sm' })}
                >
                  Open Catalogue
                </Link>
              ) : null}
            </CardHeader>
            <CardContent>
              {!dbReady ? (
                <EmptyState
                  title="PostgreSQL unconfigured"
                  description="Configure DATABASE_URL to inspect live wholesale pricing."
                />
              ) : !isApproved ? (
                <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 p-5 text-sm text-amber-900 dark:text-amber-300">
                  Your reseller profile status is{' '}
                  <span className="font-semibold">{ctx.resellerApprovalStatus ?? 'PENDING'}</span>.
                  Wholesale bundle rates unlock automatically upon administrator approval.
                </div>
              ) : comparisonRows.length === 0 ? (
                <EmptyState
                  title="No wholesale bundles published"
                  description="Active wholesale data plans will appear here once published from the Admin Console."
                />
              ) : (
                <div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:hidden">
                    {comparisonRows.slice(0, 6).map((row) => (
                      <div
                        key={row.id}
                        className="flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 p-4"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <NetworkLogo network={row.networkCode} size="sm" variant="badge" />
                            <StatusIndicator
                              tone={row.available ? 'success' : 'warning'}
                              label={row.available ? 'Available' : 'Unavailable'}
                            />
                          </div>
                          <h4 className="mt-3 font-semibold text-sm text-[#101D3A] dark:text-white">
                            {row.name}
                          </h4>
                          <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatDataAllowance(row.allowanceMb)} · {row.validityLabel}
                          </p>
                        </div>

                        <div className="mt-3 border-t border-slate-200/70 dark:border-slate-800 pt-2.5 space-y-1 text-xs">
                          <div className="flex justify-between">
                            <span className="text-slate-500 dark:text-slate-400">Wholesale:</span>
                            <span className="font-mono font-semibold text-[#101D3A] dark:text-white tabular-nums">
                              {formatNairaFromKobo(row.wholesaleKobo)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500 dark:text-slate-400">Unit Margin:</span>
                            <span className="font-mono font-semibold text-[#16A36A] dark:text-emerald-400 tabular-nums">
                              +{formatNairaFromKobo(row.unitMarginKobo)}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden lg:block overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <tr>
                          <th className="px-4 py-3">Network</th>
                          <th className="px-4 py-3">Bundle Plan</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Retail</th>
                          <th className="px-4 py-3 text-right">Wholesale</th>
                          <th className="px-4 py-3 text-right">Unit Margin</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                        {comparisonRows.slice(0, 8).map((row) => (
                          <tr
                            key={row.id}
                            className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            <td className="px-4 py-3">
                              <NetworkLogo network={row.networkCode} size="sm" variant="icon" />
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-medium text-xs text-[#101D3A] dark:text-white">
                                {row.name}
                              </div>
                              <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                {formatDataAllowance(row.allowanceMb)} · {row.validityLabel}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <StatusIndicator
                                tone={row.available ? 'success' : 'warning'}
                                label={row.available ? 'Available' : 'Unavailable'}
                              />
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {formatNairaFromKobo(row.retailKobo)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-[#101D3A] dark:text-white tabular-nums">
                              {formatNairaFromKobo(row.wholesaleKobo)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-[#16A36A] dark:text-emerald-400 tabular-nums">
                              +{formatNairaFromKobo(row.unitMarginKobo)}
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

          {/* Recent Wholesale Orders */}
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Recent Wholesale Orders</CardTitle>
                <CardDescription>
                  Recent dispatches executed from your reseller NGN wallet.
                </CardDescription>
              </div>
              <Link
                href="/reseller/transactions"
                className={buttonClassName({ variant: 'outline', size: 'sm' })}
              >
                All Transactions
              </Link>
            </CardHeader>
            <CardContent>
              {recentOrders.length === 0 ? (
                <EmptyState
                  title="No wholesale orders yet"
                  description="Placed wholesale orders and their ledger settlements will appear here."
                  actionLabel={isApproved ? 'Place Wholesale Order' : undefined}
                  actionHref={isApproved ? '/reseller/buy-data' : undefined}
                />
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="px-4 py-3">Product</th>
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

        {/* Right Business Rail: Storefront + Tools */}
        <div className="space-y-6 lg:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Store className="h-4 w-4 text-[#287BFF]" aria-hidden="true" />
                <span>Public Storefront</span>
              </CardTitle>
              <CardDescription>
                Shareable DATARA-branded store for your retail buyers.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              {storefront && storefront.isPublished ? (
                <>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3 space-y-1">
                    <p className="font-semibold text-[#101D3A] dark:text-white">
                      {storefront.storeName}
                    </p>
                    <p className="font-mono text-[11px] text-[#287BFF] truncate">
                      /store/{storefront.slug}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <CopyStoreLinkButton path={`/store/${storefront.slug}`} />
                    <Link
                      href={`/store/${storefront.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      className={buttonClassName({ variant: 'outline', size: 'sm' })}
                    >
                      <span>Preview</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </>
              ) : (
                <EmptyState
                  title="Storefront not published"
                  description="Configure your slug, store title, and shareable product links for customers."
                  actionLabel="Configure Storefront"
                  actionHref="/reseller/storefront"
                />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Reseller Growth Tools</CardTitle>
              <CardDescription>Customer directory, commissions, and velocity.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              <Link
                href="/reseller/customers"
                className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 p-3 transition-colors hover:border-[#287BFF]/50"
              >
                <span className="inline-flex items-center gap-2 font-medium text-[#101D3A] dark:text-white">
                  <Users className="h-4 w-4 text-[#287BFF]" aria-hidden="true" />
                  Downstream Customers
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              </Link>

              <Link
                href="/reseller/earnings"
                className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 p-3 transition-colors hover:border-[#287BFF]/50"
              >
                <span className="inline-flex items-center gap-2 font-medium text-[#101D3A] dark:text-white">
                  <TrendingUp className="h-4 w-4 text-[#287BFF]" aria-hidden="true" />
                  Earnings &amp; Spreads
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              </Link>

              <Link
                href="/reseller/analytics"
                className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 p-3 transition-colors hover:border-[#287BFF]/50"
              >
                <span className="inline-flex items-center gap-2 font-medium text-[#101D3A] dark:text-white">
                  <BarChart3 className="h-4 w-4 text-[#287BFF]" aria-hidden="true" />
                  Network Analytics
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              </Link>

              <Link
                href="/reseller/storefront"
                className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 p-3 transition-colors hover:border-[#287BFF]/50"
              >
                <span className="inline-flex items-center gap-2 font-medium text-[#101D3A] dark:text-white">
                  <Store className="h-4 w-4 text-[#287BFF]" aria-hidden="true" />
                  Storefront &amp; Share Links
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
