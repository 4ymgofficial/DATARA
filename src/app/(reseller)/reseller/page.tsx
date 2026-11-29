import Link from 'next/link';
import { requireReseller } from '@/lib/security/auth-guards';
import { isDatabaseConfigured } from '@/services/database/client';
import {
  getApprovedResellerCatalogue,
  getPublicOrCustomerCatalogue,
} from '@/services/catalogue/catalogue-service';
import { getCustomerWalletSummary } from '@/services/wallet/ledger-service';
import { formatDataAllowance, formatNairaFromKobo } from '@/lib/utils/currency';
import { StatMetric } from '@/components/ui/stat-metric';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusIndicator } from '@/components/ui/status-badge';
import { buttonClassName } from '@/components/ui/button';
import { NetworkLogo } from '@/components/ui/network-logo';
import { ArrowRight, DollarSign, Gift, Layers, Phone, ShieldCheck, Sparkles, TrendingUp, Wallet, Zap } from 'lucide-react';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Reseller Home',
};

export default async function ResellerOverviewPage() {
  const ctx = await requireReseller();
  const dbReady = isDatabaseConfigured();
  const isApproved = ctx.resellerApprovalStatus === 'APPROVED';

  const walletSummary = dbReady ? await getCustomerWalletSummary(ctx.userId, { limit: 5 }) : null;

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

  return (
    <div className="space-y-8">
      {/* 1. Reseller Overview Metrics Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatMetric
          label="Reseller Wallet Balance"
          value={formatNairaFromKobo(walletSummary?.wallet.availableBalanceKobo ?? 0)}
          caption={dbReady ? 'Derived from double-entry ledger' : 'PostgreSQL unconfigured'}
        />
        <StatMetric
          label="Account Status"
          value={ctx.resellerApprovalStatus ?? 'PENDING'}
          caption={isApproved ? 'Wholesale pricing active' : 'Awaiting admin approval'}
        />
        <StatMetric
          label="Reseller Tier"
          value={ctx.resellerTier ?? 'STANDARD'}
          caption="Server pricing rule tier"
        />
        <StatMetric
          label="Active Wholesale SKUs"
          value={String(comparisonRows.filter((r) => r.available).length)}
          caption={isApproved ? 'Live catalogue availability' : 'Locked until approved'}
        />
      </div>

      {/* 2. Multi-Service Quick Action Grid Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 sm:gap-4">
        <Link
          href="/reseller/buy-data"
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 shadow-xs transition-all hover:border-[#287BFF]/50 hover:shadow-md"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#287BFF]/10 text-[#287BFF]">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div className="mt-4">
            <h3 className="font-semibold text-sm text-[#101D3A] dark:text-white">Wholesale Data</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">All 4 networks</p>
          </div>
        </Link>

        <Link
          href="/reseller/airtime"
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 shadow-xs transition-all hover:border-[#16A36A]/50 hover:shadow-md"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#16A36A]/10 text-[#16A36A]">
            <Phone className="h-5 w-5" />
          </div>
          <div className="mt-4">
            <h3 className="font-semibold text-sm text-[#101D3A] dark:text-white">Wholesale Airtime</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">3.5% discount</p>
          </div>
        </Link>

        <Link
          href="/reseller/bills"
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 shadow-xs transition-all hover:border-amber-500/50 hover:shadow-md"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <Zap className="h-5 w-5" />
          </div>
          <div className="mt-4">
            <h3 className="font-semibold text-sm text-[#101D3A] dark:text-white">Bills & TV</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">DisCos & bouquets</p>
          </div>
        </Link>

        <Link
          href="/reseller/digital-products"
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 shadow-xs transition-all hover:border-purple-500/50 hover:shadow-md"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400">
            <Gift className="h-5 w-5" />
          </div>
          <div className="mt-4">
            <h3 className="font-semibold text-sm text-[#101D3A] dark:text-white">Digital Vouchers</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Gift & Gaming</p>
          </div>
        </Link>

        <Link
          href="/reseller/wallet"
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 shadow-xs transition-all hover:border-[#16A36A]/50 hover:shadow-md"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#16A36A]/10 text-[#16A36A]">
            <Wallet className="h-5 w-5" />
          </div>
          <div className="mt-4">
            <h3 className="font-semibold text-sm text-[#101D3A] dark:text-white">Fund Wallet</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Instant funding</p>
          </div>
        </Link>

        <Link
          href="/reseller/transactions"
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 shadow-xs transition-all hover:border-[#287BFF]/50 hover:shadow-md"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="mt-4">
            <h3 className="font-semibold text-sm text-[#101D3A] dark:text-white">Audit Ledger</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Settlements</p>
          </div>
        </Link>
      </div>

      {/* 3. Wholesale vs Retail Unit Margin Grid Cards */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Wholesale Rate &amp; Unit Margin Analysis</CardTitle>
            <CardDescription>
              Live reseller rates calculated against customer retail benchmarks for your approved tier.
            </CardDescription>
          </div>
          {isApproved && (
            <Link
              href="/reseller/buy-data"
              className={buttonClassName({ variant: 'primary', size: 'sm' })}
            >
              Open Full Catalogue
            </Link>
          )}
        </CardHeader>
        <CardContent>
          {!dbReady ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-6 text-center text-sm text-slate-600 dark:text-slate-400">
              PostgreSQL is not configured in this environment. Configure DATABASE_URL to inspect live
              wholesale rates.
            </div>
          ) : !isApproved ? (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 p-6 text-sm text-amber-900 dark:text-amber-300">
              Your reseller account is currently <span className="font-semibold">{ctx.resellerApprovalStatus ?? 'PENDING'}</span>.
              Wholesale bundle rates remain locked until an administrator approves your reseller profile.
            </div>
          ) : comparisonRows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-6 text-center text-sm text-slate-600 dark:text-slate-400">
              No active wholesale bundles are published yet. An administrator can publish data bundles
              from the Admin Catalogue panel.
            </div>
          ) : (
            <div>
              {/* Responsive Grid Cards (< 1024px) */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:hidden">
                {comparisonRows.map((row) => (
                  <div
                    key={row.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 shadow-xs"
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
                      <p className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                        {formatDataAllowance(row.allowanceMb)} · {row.validityLabel}
                      </p>
                    </div>

                    <div className="mt-4 border-t border-slate-100 dark:border-slate-800 pt-3 space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Wholesale Price:</span>
                        <span className="font-mono font-bold text-[#101D3A] dark:text-white tabular-nums">
                          {formatNairaFromKobo(row.wholesaleKobo)}
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-500 dark:text-slate-400">Retail Benchmark:</span>
                        <span className="font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                          {formatNairaFromKobo(row.retailKobo)}
                        </span>
                      </div>
                      <div className="flex justify-between border-t border-slate-200/60 dark:border-slate-800 pt-1">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">Unit Margin:</span>
                        <span className="font-mono font-bold text-[#16A36A] dark:text-emerald-400 tabular-nums">
                          +{formatNairaFromKobo(row.unitMarginKobo)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table View (>= 1024px) */}
              <div className="hidden lg:block overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3">Network</th>
                      <th className="px-4 py-3">Bundle Plan</th>
                      <th className="px-4 py-3">Allowance</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Retail Benchmark</th>
                      <th className="px-4 py-3 text-right">Wholesale Price</th>
                      <th className="px-4 py-3 text-right">Unit Margin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 bg-white dark:bg-[#101D3A]">
                    {comparisonRows.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="px-4 py-3">
                          <NetworkLogo network={row.networkCode} size="sm" variant="icon" />
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-[#101D3A] dark:text-white">{row.name}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {row.category} · {row.validityLabel}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                          {formatDataAllowance(row.allowanceMb)}
                        </td>
                        <td className="px-4 py-3">
                          <StatusIndicator
                            tone={row.available ? 'success' : 'warning'}
                            label={row.available ? 'Available' : 'Unavailable'}
                          />
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                          {formatNairaFromKobo(row.retailKobo)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-bold text-[#101D3A] dark:text-white tabular-nums">
                          {formatNairaFromKobo(row.wholesaleKobo)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-bold text-[#16A36A] dark:text-emerald-400 tabular-nums">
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
    </div>
  );
}
