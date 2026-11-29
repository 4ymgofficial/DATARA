import Link from 'next/link';
import { requireCustomer } from '@/lib/security/auth-guards';
import { isDatabaseConfigured } from '@/services/database/client';
import { getCustomerWalletSummary } from '@/services/wallet/ledger-service';
import { formatDateWAT, formatNairaFromKobo } from '@/lib/utils/currency';
import { StatMetric } from '@/components/ui/stat-metric';
import { StatusIndicator, type StatusTone } from '@/components/ui/status-badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { buttonClassName } from '@/components/ui/button';
import { NetworkLogo } from '@/components/ui/network-logo';
import { ArrowRight, Gift, History, Phone, PlusCircle, Smartphone, Tag, Tv, Wallet, Zap } from 'lucide-react';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Customer Home',
};

function paymentTone(status: string): StatusTone {
  switch (status) {
    case 'SUCCESSFUL':
      return 'success';
    case 'FAILED':
    case 'REVERSED':
      return 'error';
    case 'INITIALIZED':
    case 'PENDING':
    case 'ABANDONED':
      return 'warning';
    default:
      return 'neutral';
  }
}

export default async function CustomerOverviewPage() {
  const ctx = await requireCustomer();
  const dbReady = isDatabaseConfigured();
  const summary = dbReady ? await getCustomerWalletSummary(ctx.userId, { limit: 10 }) : null;

  return (
    <div className="space-y-8">
      {/* 1. Multi-Service Quick Action Grid Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 sm:gap-4">
        <Link
          href="/dashboard/buy-data"
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#287BFF]/50 hover:shadow-md"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#287BFF]/10 text-[#287BFF] transition-colors group-hover:bg-[#287BFF] group-hover:text-white">
            <Smartphone className="h-5 w-5" />
          </div>
          <div className="mt-4">
            <h3 className="font-semibold text-[#101D3A] dark:text-white text-sm">Buy Data</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Retail bundles</p>
          </div>
        </Link>

        <Link
          href="/dashboard/airtime"
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#16A36A]/50 hover:shadow-md"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#16A36A]/10 text-[#16A36A] transition-colors group-hover:bg-[#16A36A] group-hover:text-white">
            <Phone className="h-5 w-5" />
          </div>
          <div className="mt-4">
            <h3 className="font-semibold text-[#101D3A] dark:text-white text-sm">Airtime VTU</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">2% discount</p>
          </div>
        </Link>

        <Link
          href="/dashboard/bills"
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-500/50 hover:shadow-md"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 transition-colors group-hover:bg-amber-500 group-hover:text-white">
            <Zap className="h-5 w-5" />
          </div>
          <div className="mt-4">
            <h3 className="font-semibold text-[#101D3A] dark:text-white text-sm">Electricity & TV</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Tokens & bouquets</p>
          </div>
        </Link>

        <Link
          href="/dashboard/digital-products"
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-purple-500/50 hover:shadow-md"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 transition-colors group-hover:bg-purple-500 group-hover:text-white">
            <Gift className="h-5 w-5" />
          </div>
          <div className="mt-4">
            <h3 className="font-semibold text-[#101D3A] dark:text-white text-sm">Gift & Gaming</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Digital vouchers</p>
          </div>
        </Link>

        <Link
          href="/dashboard/wallet"
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#16A36A]/50 hover:shadow-md"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#16A36A]/10 text-[#16A36A] transition-colors group-hover:bg-[#16A36A] group-hover:text-white">
            <PlusCircle className="h-5 w-5" />
          </div>
          <div className="mt-4">
            <h3 className="font-semibold text-[#101D3A] dark:text-white text-sm">Fund Wallet</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Instant funding</p>
          </div>
        </Link>

        <Link
          href="/dashboard/transactions"
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#287BFF]/50 hover:shadow-md"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors group-hover:bg-[#101D3A] dark:group-hover:bg-slate-700 group-hover:text-white">
            <History className="h-5 w-5" />
          </div>
          <div className="mt-4">
            <h3 className="font-semibold text-[#101D3A] dark:text-white text-sm">Transactions</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Order receipts</p>
          </div>
        </Link>
      </div>

      {/* 2. Balance & Financial Metric Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatMetric
          label="Available Wallet Balance"
          value={formatNairaFromKobo(summary?.wallet.availableBalanceKobo ?? 0)}
          caption={dbReady ? 'Derived from double-entry ledger' : 'PostgreSQL unconfigured'}
        />
        <StatMetric
          label="Pending Deposits"
          value={formatNairaFromKobo(summary?.totals.pendingPaymentsKobo ?? 0)}
          caption="Awaiting Paystack test-mode confirmation"
        />
        <StatMetric
          label="Completed Lifetime Deposits"
          value={formatNairaFromKobo(summary?.totals.completedFundingKobo ?? 0)}
          caption="Verified ledger credits"
        />
        <StatMetric
          label="Active Currency"
          value="NGN (₦)"
          caption="Stored in integer kobo"
        />
      </div>

      {/* 3. Direct Network Quick-Jump Cards */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-[#101D3A] dark:text-white">
            Select Network to Buy Data
          </h2>
          <Link
            href="/dashboard/buy-data"
            className="text-xs font-semibold text-[#287BFF] hover:underline"
          >
            View all plans
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          {(['MTN', 'AIRTEL', 'GLO', '9MOBILE'] as const).map((net) => (
            <Link
              key={net}
              href={`/dashboard/buy-data?network=${net}`}
              className="group flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-3 shadow-xs transition-all hover:border-[#287BFF]/40 hover:shadow-sm"
            >
              <div className="flex items-center gap-3">
                <NetworkLogo network={net} size="sm" variant="icon" />
                <span className="font-semibold text-xs text-[#101D3A] dark:text-white">
                  {net === '9MOBILE' ? '9mobile' : net}
                </span>
              </div>
              <ArrowRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-[#287BFF] group-hover:translate-x-0.5 transition-all" />
            </Link>
          ))}
        </div>
      </div>

      {/* 4. Recent Wallet Transactions */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Recent Wallet Transactions</CardTitle>
            <CardDescription>
              Paystack wallet funding deposits and data purchase ledger history (Sandbox/Test Mode).
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/dashboard/wallet"
              className={buttonClassName({ variant: 'primary', size: 'sm' })}
            >
              Manage Wallet
            </Link>
            <Link
              href="/dashboard/transactions"
              className={buttonClassName({ variant: 'outline', size: 'sm' })}
            >
              All Transactions
            </Link>
          </div>
        </CardHeader>
        <CardContent>
          {!dbReady ? (
            <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-6 text-center text-sm text-slate-600 dark:text-slate-400">
              PostgreSQL is not configured in this environment. Configure DATABASE_URL to track live
              test-mode wallet transactions.
            </div>
          ) : !summary || summary.recentPayments.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-6 text-center text-sm text-slate-600 dark:text-slate-400">
              No wallet transactions recorded yet. Visit your wallet page to initialize a Paystack
              test-mode deposit.
            </div>
          ) : (
            <div>
              {/* Mobile Card List View (< 640px) */}
              <div className="space-y-3 sm:hidden">
                {summary.recentPayments.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-col gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-medium text-[#101D3A] dark:text-white truncate max-w-[180px]">
                        {p.reference}
                      </span>
                      <StatusIndicator tone={paymentTone(p.status)} label={p.status} />
                    </div>
                    <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                      <span>{p.channel} · {formatDateWAT(p.createdAt.toISOString())}</span>
                      <span className="font-mono font-bold text-sm text-[#101D3A] dark:text-white tabular-nums">
                        {formatNairaFromKobo(p.amountKobo)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table View (>= 640px) */}
              <div className="hidden sm:block overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3">Reference</th>
                      <th className="px-4 py-3">Channel</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Recorded (WAT)</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 bg-white dark:bg-[#101D3A]">
                    {summary.recentPayments.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="px-4 py-3 font-mono text-xs text-[#101D3A] dark:text-white">{p.reference}</td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                          {p.channel} ({p.paymentMode})
                        </td>
                        <td className="px-4 py-3">
                          <StatusIndicator tone={paymentTone(p.status)} label={p.status} />
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                          {formatDateWAT(p.createdAt.toISOString())}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-[#101D3A] dark:text-white tabular-nums">
                          {formatNairaFromKobo(p.amountKobo)}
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
