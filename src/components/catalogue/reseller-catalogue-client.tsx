'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Info,
  Loader2,
  Phone,
  Search,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import { formatDataAllowance, formatNairaFromKobo } from '@/lib/utils/currency';
import { Button, buttonClassName } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField, Input, Select } from '@/components/ui/input';
import { StatusIndicator } from '@/components/ui/status-badge';
import { NetworkLogo } from '@/components/ui/network-logo';
import type {
  CustomerCatalogueBundle,
  CustomerCatalogueCategory,
  CustomerCatalogueNetwork,
} from './customer-catalogue-client';

function isValidNigerianMobileFormat(raw: string): boolean {
  const cleaned = raw.replace(/[\s()-]/g, '');
  return /^(?:\+?234|0)(70|80|81|90|91)\d{8}$/.test(cleaned);
}

function createResellerIntentKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `RSL-${crypto.randomUUID()}`;
  }
  return `RSL-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

interface ResellerReceiptState {
  readonly reference: string;
  readonly networkCode: string;
  readonly bundleName: string;
  readonly recipientPhone: string;
  readonly unitPriceKobo: number;
  readonly status: string;
  readonly safeStatusLabel: string;
  readonly safeStatusDescription: string;
  readonly supplierReference: string | null;
  readonly isTest: boolean;
  readonly walletBalanceAfterKobo: number;
}

export function ResellerCatalogueClient({
  databaseConfigured,
  initialWalletBalanceKobo,
  fulfilmentMode,
  resellerTier,
  initialSelectedNetwork = 'ALL',
  initialNetworks,
  initialCategories,
  initialBundles,
  previewNotice,
}: {
  databaseConfigured: boolean;
  initialWalletBalanceKobo: number;
  fulfilmentMode: 'SANDBOX_TEST' | 'LIVE';
  resellerTier: string;
  initialSelectedNetwork?: string;
  initialNetworks: readonly CustomerCatalogueNetwork[];
  initialCategories: readonly CustomerCatalogueCategory[];
  initialBundles: readonly CustomerCatalogueBundle[];
  previewNotice: string;
}) {
  const [networks] = useState(initialNetworks);
  const [categories] = useState(initialCategories);
  const [bundles, setBundles] = useState(initialBundles);
  const [walletBalanceKobo, setWalletBalanceKobo] = useState(initialWalletBalanceKobo);

  const [selectedNetwork, setSelectedNetwork] = useState(initialSelectedNetwork);
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [loadingList, setLoadingList] = useState(false);

  const [selectedBundleId, setSelectedBundleId] = useState<string>(initialBundles[0]?.id ?? '');
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [verifiedQuote, setVerifiedQuote] = useState<CustomerCatalogueBundle | null>(null);
  const [confirmReady, setConfirmReady] = useState(false);
  const [intentIdempotencyKey, setIntentIdempotencyKey] = useState<string>(() =>
    createResellerIntentKey(),
  );

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ResellerReceiptState | null>(null);

  function resetIntent(nextBundleId?: string, nextPhone?: string) {
    setConfirmReady(false);
    setIntentIdempotencyKey(createResellerIntentKey());
    if (nextBundleId !== undefined) setSelectedBundleId(nextBundleId);
    if (nextPhone !== undefined) setRecipientPhone(nextPhone);
  }

  async function refreshCatalogue(next?: { network?: string; category?: string; q?: string }) {
    if (!databaseConfigured) return;
    setLoadingList(true);
    setErrorMessage(null);
    try {
      const qs = new URLSearchParams({
        scope: 'reseller',
        network: next?.network ?? selectedNetwork,
        category: next?.category ?? selectedCategory,
        q: (next?.q ?? searchInput).trim(),
      });
      const res = await fetch(`/api/catalogue/bundles?${qs.toString()}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? 'Failed to load reseller wholesale catalogue.');
      }
      setBundles(json.data.bundles);
      if (json.data.bundles.length > 0) {
        setVerifiedQuote(null);
        resetIntent(json.data.bundles[0].id);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to refresh wholesale catalogue.');
    } finally {
      setLoadingList(false);
    }
  }

  async function selectWholesaleBundle(bundleId: string) {
    if (!databaseConfigured) return;
    setReceipt(null);
    resetIntent(bundleId);
    setQuoteLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/catalogue/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bundleId,
          recipientPhone: recipientPhone.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? 'Unable to compute wholesale quote.');
      }
      setVerifiedQuote(json.data.bundle);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to compute quote.');
    } finally {
      setQuoteLoading(false);
    }
  }

  const activeBundle = useMemo(() => {
    if (verifiedQuote && verifiedQuote.id === selectedBundleId) return verifiedQuote;
    return bundles.find((b) => b.id === selectedBundleId) ?? null;
  }, [bundles, selectedBundleId, verifiedQuote]);

  const phoneValid = useMemo(
    () => isValidNigerianMobileFormat(recipientPhone.trim()),
    [recipientPhone],
  );
  const priceKobo = activeBundle?.quote.finalPriceKobo ?? 0;
  const remainingBalanceKobo = walletBalanceKobo - priceKobo;
  const hasSufficientBalance = activeBundle ? remainingBalanceKobo >= 0 : false;

  async function handleWholesalePurchase() {
    if (!activeBundle || !phoneValid || !hasSufficientBalance || submitting) return;
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/reseller/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bundleId: activeBundle.id,
          recipientPhone: recipientPhone.trim(),
          idempotencyKey: intentIdempotencyKey,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? 'Wholesale order failed.');
      }
      const orderData = json.data.order;
      const newBal =
        typeof json.data.walletBalanceAfterKobo === 'number'
          ? json.data.walletBalanceAfterKobo
          : remainingBalanceKobo;

      setWalletBalanceKobo(newBal);
      setReceipt({
        reference: orderData.reference,
        networkCode: orderData.networkCode,
        bundleName: orderData.bundleName ?? activeBundle.name,
        recipientPhone: orderData.recipientPhone,
        unitPriceKobo: orderData.unitPriceKobo,
        status: orderData.status,
        safeStatusLabel: orderData.safeStatusLabel ?? orderData.status,
        safeStatusDescription: orderData.safeStatusDescription ?? '',
        supplierReference: orderData.supplierReference ?? null,
        isTest: Boolean(orderData.isTest),
        walletBalanceAfterKobo: newBal,
      });
      setConfirmReady(false);
      setIntentIdempotencyKey(createResellerIntentKey());
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Wholesale purchase failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[#287BFF]/25 dark:border-[#287BFF]/40 bg-[#E8F0FF]/60 dark:bg-[#172F62]/60 px-4 py-3 text-xs text-[#172F62] dark:text-[#E8F0FF]">
        <div className="flex items-start gap-2.5">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#287BFF]" />
          <div>
            <span className="font-semibold">
              Approved Reseller ({resellerTier}) · {fulfilmentMode === 'SANDBOX_TEST' ? 'Sandbox Mode' : 'Live'} · Commission Payouts Disabled in Phase 06:
            </span>{' '}
            {previewNotice}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 rounded-lg border border-slate-200/70 dark:border-slate-700 bg-white/90 dark:bg-[#101D3A] px-3 py-1.5">
          <Wallet className="h-3.5 w-3.5 text-[#287BFF]" />
          <span className="text-slate-500 dark:text-slate-400">Wallet:</span>
          <span className="font-mono font-bold text-[#101D3A] dark:text-white tabular-nums">
            {formatNairaFromKobo(walletBalanceKobo)}
          </span>
        </div>
      </div>

      {!databaseConfigured ? (
        <Card>
          <CardContent className="p-6 text-sm text-slate-600 dark:text-slate-300">
            PostgreSQL is not configured in this environment. Wholesale catalogue pricing will
            appear once PostgreSQL is connected.
          </CardContent>
        </Card>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 dark:border-red-800/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-[#DC4545] dark:text-red-300"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {receipt ? (
        <Card className="border-[#16A36A]/40 bg-emerald-50/40 dark:bg-emerald-950/20">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-[#16A36A]" />
                <CardTitle>Wholesale Order Placed · {receipt.reference}</CardTitle>
              </div>
              <StatusIndicator
                tone={
                  receipt.status === 'SUCCESS' || receipt.status === 'COMPLETED'
                    ? 'success'
                    : receipt.status === 'FAILED'
                    ? 'error'
                    : 'warning'
                }
                label={`${receipt.safeStatusLabel}${receipt.isTest ? ' (Sandbox)' : ''}`}
              />
            </div>
            <CardDescription>{receipt.safeStatusDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="grid gap-3 sm:grid-cols-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4">
              <div>
                <div className="text-slate-500 dark:text-slate-400">Plan &amp; Network</div>
                <div className="mt-0.5 font-semibold text-[#101D3A] dark:text-white">
                  {receipt.networkCode} · {receipt.bundleName}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Downstream Recipient</div>
                <div className="mt-0.5 font-mono font-semibold text-[#101D3A] dark:text-white">
                  {receipt.recipientPhone}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Wholesale Charge</div>
                <div className="mt-0.5 font-mono font-bold text-[#101D3A] dark:text-white tabular-nums">
                  {formatNairaFromKobo(receipt.unitPriceKobo)}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Updated Balance</div>
                <div className="mt-0.5 font-mono font-bold text-[#16A36A] dark:text-emerald-400 tabular-nums">
                  {formatNairaFromKobo(receipt.walletBalanceAfterKobo)}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/reseller/transactions"
                className={buttonClassName({ variant: 'primary', size: 'sm' })}
              >
                <span>View Reseller Orders</span>
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Link>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setReceipt(null);
                  setRecipientPhone('');
                  setConfirmReady(false);
                }}
              >
                Place Another Order
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card>
            <CardHeader className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Wholesale Reseller Rate Matrix</CardTitle>
                  <CardDescription>
                    Live reseller rates compared against customer retail benchmarks and estimated
                    unit margin per bundle.
                  </CardDescription>
                </div>
                {loadingList ? <Loader2 className="h-4 w-4 animate-spin text-[#287BFF]" /> : null}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Select
                  aria-label="Filter by network"
                  value={selectedNetwork}
                  onChange={(e) => {
                    setSelectedNetwork(e.target.value);
                    void refreshCatalogue({ network: e.target.value });
                  }}
                  className="w-auto min-w-[140px]"
                >
                  <option value="ALL">All Networks</option>
                  {networks.map((n) => (
                    <option key={n.id} value={n.code}>
                      {n.displayName}
                    </option>
                  ))}
                </Select>
                <Select
                  aria-label="Filter by category"
                  value={selectedCategory}
                  onChange={(e) => {
                    setSelectedCategory(e.target.value);
                    void refreshCatalogue({ category: e.target.value });
                  }}
                  className="w-auto min-w-[150px]"
                >
                  <option value="ALL">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </Select>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void refreshCatalogue();
                  }}
                  className="flex flex-1 items-center gap-1.5"
                >
                  <Input
                    aria-label="Search wholesale bundles"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search SKU or plan..."
                  />
                  <Button type="submit" variant="outline" size="sm">
                    <Search className="h-4 w-4" />
                  </Button>
                </form>
              </div>
            </CardHeader>
            <CardContent>
              {bundles.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-6 text-center text-sm text-slate-600 dark:text-slate-400">
                  No wholesale bundles available for the current filters.
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {bundles.map((b) => {
                    const isSelected = selectedBundleId === b.id;
                    return (
                      <div
                        key={b.id}
                        className={`flex flex-col justify-between rounded-2xl border p-4 transition-all duration-150 ${
                          isSelected
                            ? 'border-[#287BFF] bg-[#E8F0FF]/40 dark:bg-[#172F62]/40 shadow-xs ring-1 ring-[#287BFF]'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <NetworkLogo network={b.networkCode} size="sm" variant="badge" />
                            <span className="inline-flex items-center rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                              {b.validityLabel}
                            </span>
                          </div>

                          <div className="pt-1">
                            <div className="text-2xl sm:text-3xl font-black tracking-tight text-[#101D3A] dark:text-white">
                              {formatDataAllowance(b.allowanceMb)}
                            </div>
                            <h4 className="mt-0.5 text-xs font-medium text-slate-600 dark:text-slate-300 line-clamp-1">{b.name}</h4>
                          </div>

                          <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-2.5 text-xs space-y-1">
                            <div className="flex justify-between items-baseline">
                              <span className="text-slate-500 dark:text-slate-400">Wholesale Rate:</span>
                              <span className="font-mono text-base font-bold text-[#287BFF] dark:text-[#3B82F6] tabular-nums">
                                {formatNairaFromKobo(b.quote.finalPriceKobo)}
                              </span>
                            </div>
                            <div className="flex justify-between text-[11px]">
                              <span className="text-slate-500 dark:text-slate-400">Retail Benchmark:</span>
                              <span className="font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                                {formatNairaFromKobo(b.quote.retailBenchmarkKobo)}
                              </span>
                            </div>
                            <div className="flex justify-between border-t border-slate-200/60 dark:border-slate-700/60 pt-1 text-[11px]">
                              <span className="text-slate-600 dark:text-slate-300 font-medium">Est. Margin:</span>
                              <span className="font-mono font-bold text-[#16A36A] dark:text-emerald-400 tabular-nums">
                                {b.quote.estimatedResellerMarginKobo !== null
                                  ? `+${formatNairaFromKobo(b.quote.estimatedResellerMarginKobo)}`
                                  : '—'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-4 flex items-center justify-end border-t border-slate-100 dark:border-slate-800 pt-3">
                          <Button
                            type="button"
                            size="sm"
                            variant={isSelected ? 'primary' : 'outline'}
                            disabled={!b.quote.isPurchasablePreview || quoteLoading}
                            onClick={() => void selectWholesaleBundle(b.id)}
                            className="w-full sm:w-auto"
                          >
                            {quoteLoading && selectedBundleId === b.id ? (
                              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                            ) : null}
                            <span>{isSelected ? 'Selected' : 'Select Wholesale Plan'}</span>
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Wholesale Order Confirmation</CardTitle>
            <CardDescription>
              Authoritative reseller rate applied server-side against your wallet ledger.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField
              id="res-phone"
              label="Downstream Buyer Number"
              hint="Accepts 08031234567 or +2348031234567. Selected network is preserved for ported numbers."
            >
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="res-phone"
                  type="tel"
                  inputMode="tel"
                  value={recipientPhone}
                  onChange={(e) => resetIntent(undefined, e.target.value)}
                  placeholder="08031234567"
                  className="pl-9 font-mono"
                />
              </div>
            </FormField>

            {recipientPhone.trim().length > 0 && !phoneValid ? (
              <p className="text-xs text-[#DC4545] dark:text-red-400">
                Enter a valid 11-digit Nigerian mobile number or +234 format.
              </p>
            ) : null}

            {activeBundle ? (
              <div className="space-y-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-600 dark:text-slate-400">Plan</span>
                  <span className="font-semibold text-right text-[#101D3A] dark:text-white">
                    {activeBundle.networkCode} · {activeBundle.name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">Retail Benchmark</span>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {formatNairaFromKobo(activeBundle.quote.retailBenchmarkKobo)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">Your Wholesale Rate</span>
                  <span className="font-mono font-bold tabular-nums text-[#101D3A] dark:text-white">
                    {formatNairaFromKobo(priceKobo)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">Estimated Unit Margin</span>
                  <span className="font-mono font-bold tabular-nums text-[#16A36A] dark:text-emerald-400">
                    {activeBundle.quote.estimatedResellerMarginKobo !== null
                      ? formatNairaFromKobo(activeBundle.quote.estimatedResellerMarginKobo)
                      : '—'}
                  </span>
                </div>
                <div className="border-t border-slate-200 dark:border-slate-800 pt-2 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-slate-400">Wallet Balance</span>
                    <span className="font-mono tabular-nums text-[#101D3A] dark:text-white">
                      {formatNairaFromKobo(walletBalanceKobo)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-slate-400">Remaining Balance</span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        hasSufficientBalance
                          ? 'text-[#16A36A] dark:text-emerald-400'
                          : 'text-[#DC4545] dark:text-red-400'
                      }`}
                    >
                      {hasSufficientBalance
                        ? formatNairaFromKobo(remainingBalanceKobo)
                        : `Short by ${formatNairaFromKobo(Math.abs(remainingBalanceKobo))}`}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Select a bundle to inspect your wholesale rate and wallet balance impact.
              </p>
            )}

            {activeBundle && !hasSufficientBalance ? (
              <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-300 space-y-2.5">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>Insufficient reseller wallet balance for this wholesale order.</span>
                </div>
                <Link
                  href="/reseller/wallet"
                  className={buttonClassName({ variant: 'primary', size: 'sm', className: 'w-full' })}
                >
                  Fund Reseller Wallet
                </Link>
              </div>
            ) : null}

            {!confirmReady ? (
              <Button
                type="button"
                className="w-full"
                disabled={
                  !activeBundle ||
                  !activeBundle.quote.isPurchasablePreview ||
                  !phoneValid ||
                  !hasSufficientBalance ||
                  quoteLoading
                }
                onClick={() => setConfirmReady(true)}
              >
                Review Wholesale Order
              </Button>
            ) : (
              <div className="space-y-2.5 rounded-xl border border-[#287BFF]/40 bg-[#E8F0FF]/50 dark:bg-[#172F62]/50 p-3.5">
                <p className="text-xs font-medium text-[#101D3A] dark:text-white">
                  Confirm wholesale debit of{' '}
                  <span className="font-mono font-bold">{formatNairaFromKobo(priceKobo)}</span> for{' '}
                  <span className="font-mono font-semibold">{recipientPhone.trim()}</span>?
                </p>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    disabled={submitting}
                    onClick={() => setConfirmReady(false)}
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    className="flex-1"
                    disabled={submitting}
                    onClick={() => void handleWholesalePurchase()}
                  >
                    {submitting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                    <span>{submitting ? 'Submitting...' : 'Confirm & Submit'}</span>
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
