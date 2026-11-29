'use client';

import { Suspense, useCallback, useEffect, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { formatDateWAT, formatNairaFromKobo, parseNairaInputToKobo } from '@/lib/utils/currency';
import { PaymentChannel } from '@/types/domain';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField, Input, Select } from '@/components/ui/input';
import { StatMetric } from '@/components/ui/stat-metric';
import { StatusIndicator, type StatusTone } from '@/components/ui/status-badge';

export interface WalletPaymentRow {
  readonly id: string;
  readonly reference: string;
  readonly gatewayProvider: string;
  readonly channel: string;
  readonly purpose: string;
  readonly paymentMode: string;
  readonly currency: string;
  readonly amountKobo: number;
  readonly feeKobo: number;
  readonly status: string;
  readonly gatewayStatus: string | null;
  readonly gatewayResponseMessage: string | null;
  readonly verifiedAt: string | null;
  readonly creditedAt: string | null;
  readonly reversedAt: string | null;
  readonly createdAt: string;
}

export interface WalletLedgerRow {
  readonly entryId: string;
  readonly direction: string;
  readonly amountKobo: number;
  readonly balanceAfterKobo: number | null;
  readonly createdAt: string;
  readonly transactionId: string;
  readonly transactionRef: string;
  readonly category: string;
  readonly description: string;
  readonly isTest: boolean;
  readonly relatedPaymentId: string | null;
}

export interface CustomerWalletInitialData {
  readonly databaseConfigured: boolean;
  readonly paystackConfigured: boolean;
  readonly paystackConfigurationIssue: string | null;
  readonly minFundingKobo: number;
  readonly maxFundingKobo: number;
  readonly wallet: {
    readonly currency: string;
    readonly availableBalanceKobo: number;
    readonly cachedBalanceKobo: number;
    readonly reconciled: boolean;
    readonly isFrozen: boolean;
    readonly ledgerEntriesCount: number;
  };
  readonly totals: {
    readonly pendingPaymentsKobo: number;
    readonly completedFundingKobo: number;
    readonly reversedFundingKobo: number;
  };
  readonly recentPayments: readonly WalletPaymentRow[];
  readonly recentLedger: readonly WalletLedgerRow[];
}

function paymentStatusTone(status: string): StatusTone {
  switch (status) {
    case 'SUCCESSFUL':
      return 'success';
    case 'FAILED':
    case 'REVERSED':
      return 'error';
    case 'ABANDONED':
    case 'PENDING':
    case 'INITIALIZED':
      return 'warning';
    default:
      return 'neutral';
  }
}

const QUICK_PRESET_NAIRA = ['1000', '2500', '5000', '10000'] as const;

function CustomerWalletInner({ initialData }: { initialData: CustomerWalletInitialData }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackReference = searchParams.get('reference') ?? searchParams.get('trxref');

  const [data, setData] = useState<CustomerWalletInitialData>(initialData);
  const [amountInput, setAmountInput] = useState('1000');
  const [channel, setChannel] = useState<PaymentChannel>(PaymentChannel.PAYSTACK_CARD);
  const [isInitializing, setIsInitializing] = useState(false);
  const [verifyingRef, setVerifyingRef] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{
    tone: 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);
  const [selectedPayment, setSelectedPayment] = useState<WalletPaymentRow | null>(null);

  const refreshWallet = useCallback(async () => {
    const res = await fetch('/api/wallet', { cache: 'no-store' });
    if (!res.ok) return;
    const payload = await res.json();
    if (!payload?.ok || !payload?.data) return;

    setData({
      databaseConfigured: payload.data.capabilities.databaseConfigured,
      paystackConfigured: payload.data.capabilities.paystackConfigured,
      paystackConfigurationIssue: payload.data.capabilities.paystackConfigurationIssue,
      minFundingKobo: payload.data.capabilities.minFundingKobo,
      maxFundingKobo: payload.data.capabilities.maxFundingKobo,
      wallet: payload.data.wallet,
      totals: payload.data.totals,
      recentPayments: payload.data.recentPayments,
      recentLedger: payload.data.recentLedger,
    });
  }, []);

  const verifyReference = useCallback(
    async (reference: string) => {
      setVerifyingRef(reference);
      setFormError(null);

      try {
        const res = await fetch('/api/wallet/fund/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reference }),
        });
        const payload = await res.json();

        if (!res.ok || !payload?.ok) {
          setStatusBanner({
            tone: 'error',
            message: payload?.error?.message ?? 'Unable to verify Paystack transaction.',
          });
          return;
        }

        const verified = payload.data;
        if (verified.status === 'SUCCESSFUL') {
          setStatusBanner({
            tone: 'success',
            message: verified.alreadyCredited
              ? `Test payment ${verified.reference} was already verified and credited to your ledger.`
              : `Test payment ${verified.reference} (${formatNairaFromKobo(verified.amountKobo)}) verified and credited to your wallet.`,
          });
        } else if (verified.status === 'PENDING') {
          setStatusBanner({
            tone: 'warning',
            message: `Payment ${verified.reference} is still pending confirmation from Paystack.`,
          });
        } else {
          setStatusBanner({
            tone: 'error',
            message: `Payment ${verified.reference} ended with status ${verified.status}. Wallet was not credited.`,
          });
        }

        await refreshWallet();
        router.refresh();
      } catch {
        setStatusBanner({
          tone: 'error',
          message: 'Network error verifying payment reference.',
        });
      } finally {
        setVerifyingRef(null);
      }
    },
    [refreshWallet, router],
  );

  useEffect(() => {
    if (!callbackReference || !data.databaseConfigured) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/wallet/fund/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reference: callbackReference }),
        });
        const payload = await res.json();
        if (cancelled) return;

        if (!res.ok || !payload?.ok) {
          setStatusBanner({
            tone: 'error',
            message: payload?.error?.message ?? 'Unable to verify Paystack transaction.',
          });
          return;
        }

        const verified = payload.data;
        if (verified.status === 'SUCCESSFUL') {
          setStatusBanner({
            tone: 'success',
            message: verified.alreadyCredited
              ? `Test payment ${verified.reference} was already verified and credited to your ledger.`
              : `Test payment ${verified.reference} (${formatNairaFromKobo(verified.amountKobo)}) verified and credited to your wallet.`,
          });
        } else if (verified.status === 'PENDING') {
          setStatusBanner({
            tone: 'warning',
            message: `Payment ${verified.reference} is still pending confirmation from Paystack.`,
          });
        } else {
          setStatusBanner({
            tone: 'error',
            message: `Payment ${verified.reference} ended with status ${verified.status}. Wallet was not credited.`,
          });
        }

        await refreshWallet();
        router.refresh();
      } catch {
        if (!cancelled) {
          setStatusBanner({
            tone: 'error',
            message: 'Network error verifying payment reference.',
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [callbackReference, data.databaseConfigured, refreshWallet, router]);

  const handleFundSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setStatusBanner(null);

    let amountKobo: number;
    try {
      amountKobo = parseNairaInputToKobo(amountInput);
    } catch {
      setFormError('Enter a valid Naira amount (up to 2 decimal places, e.g. 2500 or 2500.50).');
      return;
    }

    if (amountKobo < data.minFundingKobo) {
      setFormError(`Minimum funding amount is ${formatNairaFromKobo(data.minFundingKobo)}.`);
      return;
    }
    if (amountKobo > data.maxFundingKobo) {
      setFormError(`Maximum funding amount is ${formatNairaFromKobo(data.maxFundingKobo)}.`);
      return;
    }

    setIsInitializing(true);
    try {
      const idempotencyKey = `FUND_${crypto.randomUUID()}`;
      const res = await fetch('/api/wallet/fund/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amountKobo,
          channel,
          idempotencyKey,
        }),
      });
      const payload = await res.json();

      if (!res.ok || !payload?.ok) {
        setFormError(payload?.error?.message ?? 'Unable to start Paystack test checkout.');
        return;
      }

      const authUrl = payload.data?.authorizationUrl as string | undefined;
      if (authUrl && authUrl.startsWith('https://')) {
        window.location.assign(authUrl);
        return;
      }

      setFormError('Paystack did not return a valid HTTPS checkout URL.');
    } catch {
      setFormError('Network error initializing Paystack checkout.');
    } finally {
      setIsInitializing(false);
    }
  };

  if (!data.databaseConfigured) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Wallet Service Requires PostgreSQL Configuration</CardTitle>
          <CardDescription>
            PostgreSQL <code className="font-mono">DATABASE_URL</code> is not configured in this
            environment. No fabricated wallet balance or mock funding is displayed.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-slate-600">
          Configure <code className="font-mono font-semibold text-[#101D3A]">DATABASE_URL</code>,
          apply Drizzle migrations (<code className="font-mono">npm run db:migrate</code>), and set{' '}
          <code className="font-mono font-semibold text-[#101D3A]">PAYSTACK_SECRET_KEY</code> (test
          key <code className="font-mono">sk_test_...</code>) to enable test-mode wallet funding.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Test Mode Notice */}
      <div className="flex flex-col gap-2 rounded-xl border border-[#287BFF]/25 bg-[#E8F0FF] px-4 py-3 text-xs text-[#172F62] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5 sm:items-center">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#287BFF] sm:mt-0" aria-hidden="true" />
          <p>
            <span className="font-semibold">Paystack Test Mode Active:</span> Balances and credits
            reflect server-verified Paystack test transactions only. Real charges are disabled.
          </p>
        </div>
        <StatusIndicator
          tone={data.paystackConfigured ? 'info' : 'warning'}
          label={data.paystackConfigured ? 'TEST MODE READY' : 'GATEWAY UNCONFIGURED'}
        />
      </div>

      {statusBanner ? (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium ${
            statusBanner.tone === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : statusBanner.tone === 'warning'
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-red-200 bg-red-50 text-[#DC4545]'
          }`}
        >
          {statusBanner.tone === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{statusBanner.message}</span>
        </div>
      ) : null}

      {/* Top Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatMetric
          label="Available Wallet Balance"
          value={formatNairaFromKobo(data.wallet.availableBalanceKobo)}
          caption="Derived from posted ledger entries (NGN)"
        />
        <StatMetric
          label="Pending Payments"
          value={formatNairaFromKobo(data.totals.pendingPaymentsKobo)}
          caption="Awaiting Paystack confirmation"
        />
        <StatMetric
          label="Total Credited Funding"
          value={formatNairaFromKobo(data.totals.completedFundingKobo)}
          caption="Verified test-mode wallet deposits"
        />
        <StatMetric
          label="Ledger Integrity"
          value={data.wallet.reconciled ? 'Matched' : 'Discrepancy'}
          caption={`${data.wallet.ledgerEntriesCount} immutable ledger entries`}
        />
      </div>

      {/* Fund Wallet + Selected Payment Detail */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Fund Wallet (Paystack Test Mode)</CardTitle>
            <CardDescription>
              Limits: {formatNairaFromKobo(data.minFundingKobo)} min ·{' '}
              {formatNairaFromKobo(data.maxFundingKobo)} max.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!data.paystackConfigured ? (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                {data.paystackConfigurationIssue ??
                  'Configure PAYSTACK_SECRET_KEY (sk_test_...) and PAYMENT_MODE=test to initiate checkout.'}
              </div>
            ) : null}

            <form onSubmit={handleFundSubmit} noValidate className="space-y-4">
              <FormField
                id="fund-amount-ngn"
                label="Amount (NGN)"
                required
                hint="Converted to exact integer kobo on the server."
              >
                <Input
                  id="fund-amount-ngn"
                  type="text"
                  inputMode="decimal"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="2500"
                  disabled={isInitializing}
                />
              </FormField>

              <div className="flex flex-wrap gap-2">
                {QUICK_PRESET_NAIRA.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmountInput(preset)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 font-mono text-xs font-semibold text-[#101D3A] dark:text-slate-100 transition-colors hover:border-[#287BFF] hover:bg-[#E8F0FF] dark:hover:bg-[#172F62] cursor-pointer"
                  >
                    ₦{Number(preset).toLocaleString('en-NG')}
                  </button>
                ))}
              </div>

              <FormField id="fund-channel" label="Preferred Checkout Channel">
                <Select
                  id="fund-channel"
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as PaymentChannel)}
                  disabled={isInitializing}
                >
                  <option value={PaymentChannel.PAYSTACK_CARD}>Card / Standard Checkout</option>
                  <option value={PaymentChannel.PAYSTACK_TRANSFER}>Bank Transfer</option>
                  <option value={PaymentChannel.PAYSTACK_USSD}>USSD</option>
                </Select>
              </FormField>

              {formError ? (
                <p
                  role="alert"
                  className="rounded-lg border border-[#DC4545]/30 bg-red-50 p-3 text-xs font-medium text-[#DC4545]"
                >
                  {formError}
                </p>
              ) : null}

              <Button
                type="submit"
                variant="primary"
                fullWidth
                disabled={isInitializing || !data.paystackConfigured || data.wallet.isFrozen}
              >
                {isInitializing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Initializing Checkout...</span>
                  </>
                ) : (
                  <>
                    <span>Proceed to Paystack Test Checkout</span>
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div>
              <CardTitle>Recent Funding Payments</CardTitle>
              <CardDescription>
                Server-tracked payment references and verification status.
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => refreshWallet()}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Refresh</span>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {data.recentPayments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-6 text-center text-sm text-slate-600 dark:text-slate-400">
                No wallet funding payments recorded yet. Start a test payment on the left to test the
                Paystack verification and ledger posting flow.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="px-3.5 py-2.5">Reference</th>
                      <th className="px-3.5 py-2.5">Status</th>
                      <th className="px-3.5 py-2.5 text-right">Amount</th>
                      <th className="px-3.5 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 bg-white dark:bg-[#101D3A]">
                    {data.recentPayments.map((payment) => (
                      <tr key={payment.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="px-3.5 py-2.5">
                          <p className="font-mono text-xs font-medium text-[#101D3A] dark:text-white">
                            {payment.reference}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {formatDateWAT(payment.createdAt)} · {payment.paymentMode}
                          </p>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <StatusIndicator
                            tone={paymentStatusTone(payment.status)}
                            label={payment.status}
                          />
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-xs font-semibold text-[#101D3A] dark:text-white tabular-nums">
                          {formatNairaFromKobo(payment.amountKobo)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {(payment.status === 'INITIALIZED' || payment.status === 'PENDING') && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={verifyingRef === payment.reference}
                                onClick={() => verifyReference(payment.reference)}
                              >
                                {verifyingRef === payment.reference ? 'Checking...' : 'Verify'}
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setSelectedPayment(payment)}
                            >
                              Details
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {selectedPayment ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#101D3A] dark:text-white">
                    Payment Reference: <code className="font-mono">{selectedPayment.reference}</code>
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedPayment(null)}
                    className="font-medium text-[#287BFF] hover:underline cursor-pointer"
                  >
                    Close
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 text-slate-600 dark:text-slate-300">
                  <div>Mode: {selectedPayment.paymentMode}</div>
                  <div>Channel: {selectedPayment.channel}</div>
                  <div>Gross: {formatNairaFromKobo(selectedPayment.amountKobo)}</div>
                  <div>Gateway Fee: {formatNairaFromKobo(selectedPayment.feeKobo)}</div>
                  <div>
                    Verified: {selectedPayment.verifiedAt ? formatDateWAT(selectedPayment.verifiedAt) : 'Not verified'}
                  </div>
                  <div>
                    Credited: {selectedPayment.creditedAt ? formatDateWAT(selectedPayment.creditedAt) : 'Not credited'}
                  </div>
                </div>
                {selectedPayment.gatewayResponseMessage ? (
                  <p className="text-slate-600 dark:text-slate-400">
                    Gateway note: {selectedPayment.gatewayResponseMessage}
                  </p>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* Double-Entry Ledger History */}
      <Card>
        <CardHeader>
          <CardTitle>Double-Entry Wallet Ledger History</CardTitle>
          <CardDescription>
            Append-only financial postings recorded in integer kobo against your wallet account.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {data.recentLedger.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-6 text-center text-sm text-slate-600 dark:text-slate-400">
              No ledger entries posted yet. Verified wallet funding credits and reversals appear here.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-3">Ledger Ref</th>
                    <th className="px-4 py-3">Description</th>
                    <th className="px-4 py-3">Direction</th>
                    <th className="px-4 py-3">Posted (WAT)</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3 text-right">Balance After</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 bg-white dark:bg-[#101D3A]">
                  {data.recentLedger.map((entry) => (
                    <tr key={entry.entryId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="px-4 py-3 font-mono text-xs text-[#101D3A] dark:text-white">
                        {entry.transactionRef}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                        <p className="font-medium text-[#101D3A] dark:text-white">{entry.description}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {entry.category} · {entry.isTest ? 'TEST MODE' : 'LIVE'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold">
                          {entry.direction === 'CREDIT' ? (
                            <ArrowDownLeft className="h-3.5 w-3.5 text-[#16A36A]" aria-hidden="true" />
                          ) : (
                            <ArrowUpRight className="h-3.5 w-3.5 text-[#DC4545]" aria-hidden="true" />
                          )}
                          <span className={entry.direction === 'CREDIT' ? 'text-[#16A36A]' : 'text-[#DC4545]'}>
                            {entry.direction}
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                        {formatDateWAT(entry.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-[#101D3A] dark:text-white tabular-nums">
                        {entry.direction === 'CREDIT' ? '+' : '-'}
                        {formatNairaFromKobo(entry.amountKobo)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                        {entry.balanceAfterKobo !== null
                          ? formatNairaFromKobo(entry.balanceAfterKobo)
                          : '—'}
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

export function CustomerWalletClient({ initialData }: { initialData: CustomerWalletInitialData }) {
  return (
    <Suspense
      fallback={
        <Card>
          <CardHeader>
            <CardTitle>Loading NGN Wallet...</CardTitle>
          </CardHeader>
        </Card>
      }
    >
      <CustomerWalletInner initialData={initialData} />
    </Suspense>
  );
}
