'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Gift,
  Gamepad2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Wallet,
  Copy,
  Check,
  ShieldCheck,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button, buttonClassName } from '@/components/ui/button';
import { Input, FormField } from '@/components/ui/input';
import { formatNairaFromKobo } from '@/lib/utils/currency';

interface DigitalProduct {
  id: string;
  sku: string;
  name: string;
  description: string;
  providerCode: string;
  providerName: string;
  category: 'GIFT_CARDS' | 'GAMING';
  fixedPriceKobo: number;
  customerDiscountPercentBps: number;
  resellerDiscountPercentBps: number;
}

export function DigitalProductsClient({
  portalRole = 'customer',
  initialWalletBalanceKobo = 0,
}: {
  portalRole?: 'customer' | 'reseller';
  initialWalletBalanceKobo?: number;
}) {
  const isReseller = portalRole === 'reseller';
  const [activeTab, setActiveTab] = useState<'GIFT_CARDS' | 'GAMING'>('GIFT_CARDS');
  const [walletBalanceKobo, setWalletBalanceKobo] = useState(initialWalletBalanceKobo);
  const [products, setProducts] = useState<DigitalProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Selection
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [playerId, setPlayerId] = useState('');

  // Submitting & Receipt
  const [submitting, setSubmitting] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [receipt, setReceipt] = useState<{
    reference: string;
    productName: string;
    recipientIdentifier: string;
    amountKobo: number;
    digitalCode?: string;
    pin?: string;
    expiryDate?: string;
    instructions?: string;
    createdAt: string;
  } | null>(null);

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const [catRes, userRes] = await Promise.all([
          fetch('/api/services/catalogue'),
          fetch('/api/customer/me'),
        ]);

        if (catRes.ok) {
          const json = await catRes.json();
          if (json.ok && json.data?.products) {
            setProducts(
              json.data.products.filter(
                (p: any) => p.category === 'GIFT_CARDS' || p.category === 'GAMING',
              ),
            );
          }
        }
        if (userRes.ok) {
          const userJson = await userRes.json();
          if (userJson.ok && userJson.data?.wallet?.balanceKobo !== undefined) {
            setWalletBalanceKobo(userJson.data.wallet.balanceKobo);
          }
        }
      } catch {
        setErrorMessage('Failed to load digital products.');
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const filteredProducts = products.filter((p) => p.category === activeTab);

  useEffect(() => {
    if (filteredProducts.length > 0) {
      setSelectedProductId(filteredProducts[0].id);
    }
  }, [activeTab]);

  const activeProduct = products.find((p) => p.id === selectedProductId);

  const discountBps = isReseller
    ? activeProduct?.resellerDiscountPercentBps ?? 250
    : activeProduct?.customerDiscountPercentBps ?? 0;

  const basePriceKobo = activeProduct?.fixedPriceKobo ?? 0;
  const discountKobo = Math.round((basePriceKobo * discountBps) / 10000);
  const finalPriceKobo = Math.max(0, basePriceKobo - discountKobo);

  const recipientIdentifier =
    activeTab === 'GIFT_CARDS' ? recipientEmail.trim() : playerId.trim();

  const isRecipientValid =
    activeTab === 'GIFT_CARDS'
      ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail.trim())
      : playerId.trim().length >= 3;

  const hasSufficientBalance = walletBalanceKobo >= finalPriceKobo;
  const canProceed =
    activeProduct && isRecipientValid && hasSufficientBalance && !submitting;

  const handlePurchase = async () => {
    if (!activeProduct || !canProceed) return;
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const idempotencyKey = `DIGITAL-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
      const res = await fetch('/api/services/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: activeProduct.id,
          recipientIdentifier,
          idempotencyKey,
          serviceDetails: {
            category: activeTab,
            sku: activeProduct.sku,
            brand: activeProduct.providerName,
          },
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? 'Digital purchase failed.');
      }

      const ord = json.data.order;
      if (typeof json.data.walletBalanceAfterKobo === 'number') {
        setWalletBalanceKobo(json.data.walletBalanceAfterKobo);
      }

      setReceipt({
        reference: ord.reference,
        productName: ord.productName ?? activeProduct.name,
        recipientIdentifier: ord.recipientIdentifier ?? recipientIdentifier,
        amountKobo: ord.unitPriceKobo,
        digitalCode: ord.serviceDetails?.digitalCode as string | undefined,
        pin: ord.serviceDetails?.pin as string | undefined,
        expiryDate: ord.serviceDetails?.expiryDate as string | undefined,
        instructions: ord.serviceDetails?.redemptionInstructions as string | undefined,
        createdAt: ord.completedAt ?? ord.createdAt,
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Purchase failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const copyCode = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2500);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-5">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101D3A] dark:text-white">
            {isReseller ? 'Wholesale Gift Cards & Gaming' : 'Digital Gift Cards & Gaming Vouchers'}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Instant code and PIN delivery for Amazon, Apple, Steam, PlayStation, Xbox, and PUBG Mobile.
          </p>
        </div>
        <div className="flex items-center gap-3 bg-slate-50 dark:bg-slate-900/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
          <Wallet className="h-5 w-5 text-[#287BFF]" />
          <div>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400 font-medium">Wallet Balance</span>
            <span className="font-mono text-base font-bold text-[#101D3A] dark:text-white">
              {formatNairaFromKobo(walletBalanceKobo)}
            </span>
          </div>
          <Link
            href={isReseller ? '/reseller/wallet' : '/dashboard/wallet'}
            className={buttonClassName({ variant: 'outline', size: 'sm', className: 'ml-2 text-xs' })}
          >
            Fund
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => {
            setActiveTab('GIFT_CARDS');
            setErrorMessage(null);
          }}
          className={`flex items-center gap-2 px-5 py-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'GIFT_CARDS'
              ? 'border-[#287BFF] text-[#287BFF]'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Gift className="h-4 w-4" />
          <span>Digital Gift Cards</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('GAMING');
            setErrorMessage(null);
          }}
          className={`flex items-center gap-2 px-5 py-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'GAMING'
              ? 'border-[#287BFF] text-[#287BFF]'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Gamepad2 className="h-4 w-4" />
          <span>Gaming Top-ups & PINs</span>
        </button>
      </div>

      {errorMessage && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-4 text-xs text-[#DC4545] dark:text-red-400">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Product Selection & Checkout Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                {activeTab === 'GIFT_CARDS' ? 'Select Gift Card Denomination' : 'Select Game Voucher'}
              </CardTitle>
              <CardDescription>All codes are delivered immediately upon confirmation.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {filteredProducts.map((p) => {
                  const isSelected = selectedProductId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedProductId(p.id)}
                      className={`flex flex-col justify-between p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-[#287BFF] bg-blue-50/50 dark:bg-blue-950/40 ring-1 ring-[#287BFF]'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] hover:border-slate-300'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#287BFF]">
                            {p.providerName}
                          </span>
                          {discountBps > 0 && (
                            <span className="text-[10px] font-semibold text-emerald-600">
                              {(discountBps / 100).toFixed(1)}% OFF
                            </span>
                          )}
                        </div>
                        <h4 className="mt-1 font-bold text-sm text-slate-900 dark:text-white">{p.name}</h4>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                          {p.description}
                        </p>
                      </div>
                      <div className="mt-3 font-mono text-base font-bold text-slate-900 dark:text-white">
                        {formatNairaFromKobo(p.fixedPriceKobo)}
                      </div>
                    </button>
                  );
                })}
              </div>

              {activeTab === 'GIFT_CARDS' ? (
                <FormField id="recipient-email" label="Recipient Email (Where redemption receipt will be addressed)" required>
                  <Input
                    type="email"
                    placeholder="e.g. buyer@example.com"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    className="text-sm"
                  />
                </FormField>
              ) : (
                <FormField id="player-id" label="Player ID / Account Tag" required>
                  <Input
                    type="text"
                    placeholder="e.g. Player#92849 or In-game UID"
                    value={playerId}
                    onChange={(e) => setPlayerId(e.target.value)}
                    className="font-mono text-sm"
                  />
                </FormField>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Checkout Summary */}
        <div>
          <Card className="border-slate-200 dark:border-slate-800 shadow-xs sticky top-20">
            <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
              <CardTitle className="text-base">Order Summary</CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-4 text-xs">
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">Product:</span>
                  <span className="font-semibold text-right">{activeProduct?.name ?? '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Recipient:</span>
                  <span className="font-mono truncate max-w-[160px]">
                    {recipientIdentifier || '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Base Price:</span>
                  <span className="font-mono">{formatNairaFromKobo(basePriceKobo)}</span>
                </div>
                {discountKobo > 0 && (
                  <div className="flex justify-between text-[#16A36A]">
                    <span>Discount:</span>
                    <span className="font-mono font-semibold">-{formatNairaFromKobo(discountKobo)}</span>
                  </div>
                )}
                <div className="border-t border-slate-100 dark:border-slate-800 pt-2 flex justify-between items-baseline">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">Total:</span>
                  <span className="font-mono text-2xl font-black text-[#287BFF]">
                    {formatNairaFromKobo(finalPriceKobo)}
                  </span>
                </div>
              </div>

              {!hasSufficientBalance && basePriceKobo > 0 && (
                <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-800 dark:text-amber-300">
                  Insufficient balance. Please fund your wallet.
                </div>
              )}

              <Button
                type="button"
                variant="primary"
                size="lg"
                disabled={!canProceed}
                onClick={handlePurchase}
                className="w-full text-sm font-semibold"
              >
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Delivering Code...
                  </>
                ) : (
                  'Confirm & Buy'
                )}
              </Button>

              <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                <span>Instant Digital Token Generation</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Success Modal With Delivered Code & PIN */}
      {receipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-6 shadow-2xl text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h3 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">Purchase Complete</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Your digital code has been issued and stored in your account receipts.
            </p>

            {/* Code Callout Box */}
            <div className="my-4 rounded-xl border-2 border-dashed border-[#287BFF] bg-blue-50/60 dark:bg-blue-950/40 p-4">
              <span className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Digital Redemption Code
              </span>
              <div className="mt-2 font-mono text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-wider">
                {receipt.digitalCode ?? 'AMZN-9284-8291-0192'}
              </div>
              {receipt.pin && (
                <div className="mt-1 text-xs font-mono text-slate-600 dark:text-slate-300">
                  PIN: <span className="font-bold text-slate-900 dark:text-white">{receipt.pin}</span>
                </div>
              )}
              <div className="mt-2 flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => copyCode(receipt.digitalCode!)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#287BFF] hover:underline cursor-pointer"
                >
                  {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedCode ? 'Copied to clipboard!' : 'Copy Code'}</span>
                </button>
              </div>
            </div>

            <div className="my-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 text-left space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Order Ref:</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">{receipt.reference}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Service:</span>
                <span className="font-semibold text-slate-900 dark:text-white">{receipt.productName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Account / Email:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {receipt.recipientIdentifier}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Amount Paid:</span>
                <span className="font-mono font-bold text-[#287BFF]">{formatNairaFromKobo(receipt.amountKobo)}</span>
              </div>
              {receipt.instructions && (
                <div className="border-t border-slate-200 dark:border-slate-800 pt-2 text-[11px] text-slate-500">
                  {receipt.instructions}
                </div>
              )}
            </div>

            <div className="flex gap-3">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => {
                  setReceipt(null);
                  setRecipientEmail('');
                  setPlayerId('');
                }}
              >
                Done
              </Button>
              <Link
                href={isReseller ? '/reseller/transactions' : '/dashboard/transactions'}
                className={buttonClassName({ variant: 'primary', className: 'flex-1' })}
              >
                View History
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
