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
  Star,
  Wallet,
} from 'lucide-react';
import { formatDataAllowance, formatNairaFromKobo } from '@/lib/utils/currency';
import { Button, buttonClassName } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField, Input, Select } from '@/components/ui/input';
import { StatusIndicator } from '@/components/ui/status-badge';
import { NetworkLogo } from '@/components/ui/network-logo';
import type { AuthoritativePriceQuote } from '@/types/domain';

export interface CustomerCatalogueNetwork {
  readonly id: string;
  readonly code: string;
  readonly displayName: string;
  readonly brandColorHex: string;
  readonly isActive: boolean;
  readonly isInMaintenance: boolean;
  readonly maintenanceMessage: string | null;
  readonly bundleCount: number;
}

export interface CustomerCatalogueCategory {
  readonly id: string;
  readonly code: string;
  readonly name: string;
}

export interface CustomerCatalogueBundle {
  readonly id: string;
  readonly networkCode: string;
  readonly networkName: string;
  readonly sku: string;
  readonly name: string;
  readonly category: string;
  readonly allowanceMb: number;
  readonly validityDays: number;
  readonly validityLabel: string;
  readonly description: string | null;
  readonly isFeatured: boolean;
  readonly quote: AuthoritativePriceQuote;
}

interface PurchaseReceiptState {
  readonly id: string;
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

function isValidNigerianMobileFormat(raw: string): boolean {
  const cleaned = raw.replace(/[\s()-]/g, '');
  return /^(?:\+?234|0)(70|80|81|90|91)\d{8}$/.test(cleaned);
}

function createPurchaseIntentKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `CUST-${crypto.randomUUID()}`;
  }
  return `CUST-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function CustomerCatalogueClient({
  databaseConfigured,
  initialWalletBalanceKobo,
  fulfilmentMode,
  initialSelectedNetwork = 'ALL',
  initialNetworks,
  initialCategories,
  initialBundles,
  previewNotice,
}: {
  databaseConfigured: boolean;
  initialWalletBalanceKobo: number;
  fulfilmentMode: 'SANDBOX_TEST' | 'LIVE';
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
    createPurchaseIntentKey(),
  );

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<PurchaseReceiptState | null>(null);

  function resetIntent(nextBundleId?: string, nextPhone?: string) {
    setConfirmReady(false);
    setIntentIdempotencyKey(createPurchaseIntentKey());
    if (nextBundleId !== undefined) {
      setSelectedBundleId(nextBundleId);
    }
    if (nextPhone !== undefined) {
      setRecipientPhone(nextPhone);
    }
  }

  async function refreshCatalogue(next?: { network?: string; category?: string; q?: string }) {
    if (!databaseConfigured) return;
    setLoadingList(true);
    setErrorMessage(null);
    try {
      const qs = new URLSearchParams({
        scope: 'retail',
        network: next?.network ?? selectedNetwork,
        category: next?.category ?? selectedCategory,
        q: (next?.q ?? searchInput).trim(),
      });
      const res = await fetch(`/api/catalogue/bundles?${qs.toString()}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? 'Failed to load data catalogue.');
      }
      setBundles(json.data.bundles);
      if (json.data.bundles.length > 0) {
        setVerifiedQuote(null);
        resetIntent(json.data.bundles[0].id);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to refresh catalogue.');
    } finally {
      setLoadingList(false);
    }
  }

  async function selectAndVerifyBundle(bundleId: string) {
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
        throw new Error(json.error?.message ?? 'Unable to fetch authoritative price quote.');
      }
      setVerifiedQuote(json.data.bundle);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to compute price quote.');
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

  async function handleConfirmPurchase() {
    if (!activeBundle || !phoneValid || !hasSufficientBalance || submitting) return;
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/customer/purchase', {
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
        throw new Error(json.error?.message ?? 'Data purchase could not be completed.');
      }
      const orderData = json.data.order;
      const newBal =
        typeof json.data.walletBalanceAfterKobo === 'number'
          ? json.data.walletBalanceAfterKobo
          : remainingBalanceKobo;

      setWalletBalanceKobo(newBal);
      setReceipt({
        id: orderData.id,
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
      setIntentIdempotencyKey(createPurchaseIntentKey());
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Purchase request failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[#287BFF]/25 dark:border-[#287BFF]/40 bg-[#E8F0FF]/60 dark:bg-[#172F62]/60 px-4 py-3 text-xs text-[#172F62] dark:text-[#E8F0FF]">
        <div className="flex items-start gap-2.5">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#287BFF]" />
          <span>
            <strong className="font-semibold">
              {fulfilmentMode === 'SANDBOX_TEST' ? 'Sandbox / Test Fulfilment Mode:' : 'Live Mode:'}
            </strong>{' '}
            {previewNotice}
          </span>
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
            PostgreSQL is not configured in this environment. Live retail data bundles will appear
            once the database is connected and populated by Platform Administration.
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
                <CardTitle>Order Submitted · {receipt.reference}</CardTitle>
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
                <div className="text-slate-500 dark:text-slate-400">Recipient Number</div>
                <div className="mt-0.5 font-mono font-semibold text-[#101D3A] dark:text-white">
                  {receipt.recipientPhone}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Amount</div>
                <div className="mt-0.5 font-mono font-bold text-[#101D3A] dark:text-white tabular-nums">
                  {formatNairaFromKobo(receipt.unitPriceKobo)}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Updated Wallet Balance</div>
                <div className="mt-0.5 font-mono font-bold text-[#16A36A] dark:text-emerald-400 tabular-nums">
                  {formatNairaFromKobo(receipt.walletBalanceAfterKobo)}
                </div>
              </div>
            </div>

            {receipt.supplierReference ? (
              <p className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                Provider Reference: {receipt.supplierReference}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/dashboard/transactions"
                className={buttonClassName({ variant: 'primary', size: 'sm' })}
              >
                <span>View Order History</span>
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
                Buy Another Bundle
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Step 1: Select Network */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Step 1 · Select Network
          </h2>
          {selectedNetwork !== 'ALL' ? (
            <button
              type="button"
              onClick={() => {
                setSelectedNetwork('ALL');
                void refreshCatalogue({ network: 'ALL' });
              }}
              className="text-xs font-medium text-[#287BFF] hover:underline"
            >
              Show all networks
            </button>
          ) : null}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {networks.map((net) => {
            const isSelected = selectedNetwork === net.code;
            return (
              <button
                key={net.id}
                type="button"
                onClick={() => {
                  const next = isSelected ? 'ALL' : net.code;
                  setSelectedNetwork(next);
                  void refreshCatalogue({ network: next });
                }}
                className={`cursor-pointer rounded-2xl border p-4 text-left transition-all duration-150 ${
                  isSelected
                    ? 'border-[#287BFF] bg-[#E8F0FF]/60 dark:bg-[#172F62]/60 shadow-xs ring-1 ring-[#287BFF]'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <NetworkLogo network={net.code} size="sm" variant="icon" />
                  <StatusIndicator
                    tone={!net.isActive ? 'error' : net.isInMaintenance ? 'warning' : 'success'}
                    label={!net.isActive ? 'Offline' : net.isInMaintenance ? 'Maintenance' : 'Ready'}
                  />
                </div>
                <h3 className="mt-3 font-semibold text-sm text-[#101D3A] dark:text-white">{net.displayName}</h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {net.bundleCount} active plan(s)
                </p>
                {net.isInMaintenance && net.maintenanceMessage ? (
                  <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-400">{net.maintenanceMessage}</p>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2 & Step 3/4 */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Step 2 · Select Data Bundle</CardTitle>
                  <CardDescription>
                    Server-verified prices in NGN. Select any available bundle to continue.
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
                    aria-label="Search bundles"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search data allowance or bundle..."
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
                  No data bundles available for the selected filters yet.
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

                          {b.description ? (
                            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{b.description}</p>
                          ) : null}
                          {!b.quote.isPurchasablePreview && b.quote.unavailabilityReason ? (
                            <p className="text-xs text-amber-700 dark:text-amber-400">{b.quote.unavailabilityReason}</p>
                          ) : null}
                        </div>

                        <div className="mt-4 flex items-end justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                          <div>
                            <div className="font-mono text-xl sm:text-2xl font-bold text-[#287BFF] dark:text-[#3B82F6] tabular-nums">
                              {formatNairaFromKobo(b.quote.finalPriceKobo)}
                            </div>
                            {b.quote.promoApplied ? (
                              <span className="text-[11px] font-semibold text-[#16A36A]">
                                Promo (reg {formatNairaFromKobo(b.quote.basePriceKobo)})
                              </span>
                            ) : null}
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant={isSelected ? 'primary' : 'outline'}
                            disabled={!b.quote.isPurchasablePreview || quoteLoading}
                            onClick={() => void selectAndVerifyBundle(b.id)}
                          >
                            {quoteLoading && selectedBundleId === b.id ? (
                              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                            ) : null}
                            <span>{isSelected ? 'Selected' : 'Select Plan'}</span>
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

        {/* Step 3 & Step 4: Phone Input & Explicit Confirmation Panel */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Step 3 &amp; 4 · Recipient &amp; Confirm</CardTitle>
            <CardDescription>
              Enter the Nigerian mobile number and confirm wallet debit before dispatch.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField
              id="cust-phone"
              label="Recipient Nigerian Phone Number"
              hint="Accepts 08031234567 or +2348031234567. Ported numbers keep their selected network — we never override your chosen network."
            >
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="cust-phone"
                  type="tel"
                  inputMode="tel"
                  value={recipientPhone}
                  onChange={(e) => {
                    resetIntent(undefined, e.target.value);
                  }}
                  placeholder="08031234567"
                  className="pl-9 font-mono"
                  required
                />
              </div>
            </FormField>

            {recipientPhone.trim().length > 0 && !phoneValid ? (
              <p className="text-xs text-[#DC4545] dark:text-red-400">
                Enter a valid 11-digit Nigerian number (070, 080, 081, 090, 091) or +234 format.
              </p>
            ) : null}

            {activeBundle ? (
              <div className="space-y-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-600 dark:text-slate-400">Network</span>
                  <span className="font-semibold text-[#101D3A] dark:text-white">
                    {activeBundle.networkName}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-600 dark:text-slate-400">Bundle</span>
                  <span className="font-semibold text-right text-[#101D3A] dark:text-white">
                    {activeBundle.name}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-600 dark:text-slate-400">Allowance / Validity</span>
                  <span className="font-mono text-[#101D3A] dark:text-white">
                    {formatDataAllowance(activeBundle.allowanceMb)} · {activeBundle.validityLabel}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-600 dark:text-slate-400">Recipient</span>
                  <span className="font-mono font-semibold text-[#101D3A] dark:text-white">
                    {recipientPhone.trim() || 'Not entered'}
                  </span>
                </div>

                <div className="border-t border-slate-200 dark:border-slate-800 pt-2.5 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-slate-400">Current Wallet Balance</span>
                    <span className="font-mono tabular-nums text-[#101D3A] dark:text-white">
                      {formatNairaFromKobo(walletBalanceKobo)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-medium text-slate-700 dark:text-slate-300">Total Price</span>
                    <span className="font-mono text-base font-bold text-[#101D3A] dark:text-white tabular-nums">
                      {formatNairaFromKobo(priceKobo)}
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
                Select a data bundle to review price and wallet impact.
              </p>
            )}

            {activeBundle && !hasSufficientBalance ? (
              <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-300 space-y-2.5">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Insufficient wallet balance for this bundle. Fund your wallet first to proceed.
                  </span>
                </div>
                <Link
                  href="/dashboard/wallet"
                  className={buttonClassName({ variant: 'primary', size: 'sm', className: 'w-full' })}
                >
                  Fund Wallet Now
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
                Review &amp; Confirm Purchase
              </Button>
            ) : (
              <div className="space-y-2.5 rounded-xl border border-[#287BFF]/40 bg-[#E8F0FF]/50 dark:bg-[#172F62]/50 p-3.5">
                <p className="text-xs font-medium text-[#101D3A] dark:text-white">
                  Confirm debit of{' '}
                  <span className="font-mono font-bold">{formatNairaFromKobo(priceKobo)}</span> for{' '}
                  <span className="font-mono font-semibold">{recipientPhone.trim()}</span> on{' '}
                  <span className="font-semibold">{activeBundle?.networkCode}</span>?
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
                    onClick={() => void handleConfirmPurchase()}
                  >
                    {submitting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                    <span>{submitting ? 'Processing...' : 'Pay & Buy Data'}</span>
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
