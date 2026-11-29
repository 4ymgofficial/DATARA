'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Phone,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Wallet,
  Receipt,
  ArrowRight,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button, buttonClassName } from '@/components/ui/button';
import { Input, FormField } from '@/components/ui/input';
import { NetworkLogo } from '@/components/ui/network-logo';
import { formatNairaFromKobo } from '@/lib/utils/currency';
import type { NetworkCode } from '@/types/domain';

interface AirtimeProduct {
  id: string;
  sku: string;
  name: string;
  providerCode: string;
  minAmountKobo: number;
  maxAmountKobo: number;
  customerDiscountPercentBps: number;
  resellerDiscountPercentBps: number;
}

const PRESET_AMOUNTS = [100, 200, 500, 1000, 2000, 5000];

export function AirtimePurchaseClient({
  portalRole = 'customer',
  initialWalletBalanceKobo = 0,
}: {
  portalRole?: 'customer' | 'reseller';
  initialWalletBalanceKobo?: number;
}) {
  const isReseller = portalRole === 'reseller';
  const [walletBalanceKobo, setWalletBalanceKobo] = useState(initialWalletBalanceKobo);
  const [selectedNetwork, setSelectedNetwork] = useState<NetworkCode>('MTN');
  const [phone, setPhone] = useState('');
  const [amountNaira, setAmountNaira] = useState<number | ''>(500);
  const [products, setProducts] = useState<AirtimeProduct[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [receipt, setReceipt] = useState<{
    reference: string;
    productName: string;
    phone: string;
    unitPriceKobo: number;
    operatorRef: string | null;
    createdAt: string;
  } | null>(null);

  useEffect(() => {
    async function loadData() {
      try {
        setLoadingProducts(true);
        const [catRes, userRes] = await Promise.all([
          fetch('/api/services/catalogue?category=AIRTIME'),
          fetch('/api/customer/me'),
        ]);

        if (catRes.ok) {
          const catJson = await catRes.json();
          if (catJson.ok && catJson.data?.products) {
            setProducts(catJson.data.products);
          }
        }
        if (userRes.ok) {
          const userJson = await userRes.json();
          if (userJson.ok && userJson.data?.wallet?.balanceKobo !== undefined) {
            setWalletBalanceKobo(userJson.data.wallet.balanceKobo);
          }
        }
      } catch {
        setErrorMessage('Failed to load airtime products.');
      } finally {
        setLoadingProducts(false);
      }
    }
    loadData();
  }, []);

  const activeProduct = useMemo(() => {
    return products.find((p) => p.providerCode === selectedNetwork) ?? products[0];
  }, [products, selectedNetwork]);

  const discountBps = isReseller
    ? activeProduct?.resellerDiscountPercentBps ?? 350
    : activeProduct?.customerDiscountPercentBps ?? 200;

  const rawAmountKobo = typeof amountNaira === 'number' && amountNaira > 0 ? amountNaira * 100 : 0;
  const discountKobo = Math.round((rawAmountKobo * discountBps) / 10000);
  const finalPriceKobo = Math.max(0, rawAmountKobo - discountKobo);

  const isPhoneValid = /^(0(70|80|81|90|91)\d{8}|\+?234(70|80|81|90|91)\d{8})$/.test(
    phone.replace(/[\s()-]/g, ''),
  );

  const hasSufficientBalance = walletBalanceKobo >= finalPriceKobo;
  const isValidAmount =
    rawAmountKobo >= (activeProduct?.minAmountKobo ?? 5000) &&
    rawAmountKobo <= (activeProduct?.maxAmountKobo ?? 50000000);

  const canProceed = isPhoneValid && isValidAmount && hasSufficientBalance && !submitting;

  const handlePurchase = async () => {
    if (!activeProduct || !canProceed) return;
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const idempotencyKey = `AIRTIME-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
      const res = await fetch('/api/services/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: activeProduct.id,
          rawAmountKobo,
          recipientIdentifier: phone.trim(),
          idempotencyKey,
          serviceDetails: {
            network: selectedNetwork,
            requestedAmountNaira: amountNaira,
          },
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? 'Airtime purchase failed.');
      }

      const ord = json.data.order;
      if (typeof json.data.walletBalanceAfterKobo === 'number') {
        setWalletBalanceKobo(json.data.walletBalanceAfterKobo);
      }

      setReceipt({
        reference: ord.reference,
        productName: ord.productName ?? `${selectedNetwork} Airtime`,
        phone: ord.recipientPhone ?? phone,
        unitPriceKobo: ord.unitPriceKobo,
        operatorRef: ord.supplierReference,
        createdAt: ord.completedAt ?? ord.createdAt,
      });

      setShowConfirmModal(false);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Purchase failed. Please try again.');
      setShowConfirmModal(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Wallet Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-5">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101D3A] dark:text-white">
            {isReseller ? 'Wholesale Airtime VTU' : 'Instant Airtime Recharge'}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {isReseller
              ? 'Wholesale airtime top-up for all Nigerian mobile networks with preferential tier discount.'
              : 'Direct recharge to MTN, Airtel, Glo, and 9mobile with instant server discount.'}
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

      {errorMessage && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-4 text-xs text-[#DC4545] dark:text-red-400">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Main Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left Column: Form */}
        <div className="space-y-6 lg:col-span-2">
          {/* Step 1: Network Selection */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">1. Select Mobile Network</CardTitle>
              <CardDescription>Choose the Nigerian telecommunications provider.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(['MTN', 'AIRTEL', 'GLO', '9MOBILE'] as NetworkCode[]).map((net) => {
                  const isSelected = selectedNetwork === net;
                  return (
                    <button
                      key={net}
                      type="button"
                      onClick={() => setSelectedNetwork(net as NetworkCode)}
                      className={`flex flex-col items-center justify-center p-4 rounded-xl border text-center transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[#287BFF] bg-blue-50/50 dark:bg-blue-950/40 ring-2 ring-[#287BFF]'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <NetworkLogo network={net} size="md" variant="icon" />
                      <span className="mt-2 text-xs font-bold text-[#101D3A] dark:text-white">{net}</span>
                      <span className="text-[10px] text-[#16A36A] font-semibold mt-0.5">
                        {(discountBps / 100).toFixed(1)}% OFF
                      </span>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Step 2: Phone & Amount */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">2. Recipient & Recharge Amount</CardTitle>
              <CardDescription>Enter mobile line and recharge value.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <FormField id="phone" label="Recipient Phone Number" required>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Phone className="h-4 w-4" />
                  </div>
                  <Input
                    type="tel"
                    inputMode="tel"
                    placeholder="08031234567 or +234..."
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="pl-9 font-mono text-sm"
                  />
                </div>
                {phone.length > 0 && !isPhoneValid && (
                  <p className="mt-1 text-xs text-red-500">
                    Please enter a valid 11-digit Nigerian mobile number (e.g. 08031234567).
                  </p>
                )}
              </FormField>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Quick Amount (NGN)
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {PRESET_AMOUNTS.map((amt) => {
                    const isSelected = amountNaira === amt;
                    return (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setAmountNaira(amt)}
                        className={`py-2 px-3 rounded-lg border text-xs font-mono font-bold transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[#287BFF] bg-[#287BFF] text-white shadow-xs'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                        }`}
                      >
                        ₦{amt.toLocaleString()}
                      </button>
                    );
                  })}
                </div>
              </div>

              <FormField id="custom-amount" label="Or Custom Amount (₦50 – ₦500,000)">
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none font-bold text-slate-400">
                    ₦
                  </div>
                  <Input
                    type="number"
                    min={50}
                    max={500000}
                    step={10}
                    placeholder="Enter amount"
                    value={amountNaira}
                    onChange={(e) => setAmountNaira(e.target.value === '' ? '' : Number(e.target.value))}
                    className="pl-8 font-mono text-sm"
                  />
                </div>
              </FormField>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Order Summary & Action */}
        <div className="space-y-4">
          <Card className="border-slate-200 dark:border-slate-800 shadow-xs sticky top-20">
            <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
              <CardTitle className="text-base flex items-center justify-between">
                <span>Order Summary</span>
                <span className="text-xs font-normal text-slate-500">Live Quote</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Network:</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{selectedNetwork}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Recipient:</span>
                  <span className="font-mono text-slate-900 dark:text-white">
                    {phone.trim() || '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Face Value:</span>
                  <span className="font-mono text-slate-900 dark:text-white">
                    {formatNairaFromKobo(rawAmountKobo)}
                  </span>
                </div>
                <div className="flex justify-between text-[#16A36A]">
                  <span className="font-medium">Discount ({(discountBps / 100).toFixed(1)}%):</span>
                  <span className="font-mono font-semibold">-{formatNairaFromKobo(discountKobo)}</span>
                </div>
                <div className="border-t border-slate-100 dark:border-slate-800 pt-3 flex justify-between items-baseline">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">You Pay:</span>
                  <span className="font-mono text-2xl font-black text-[#287BFF]">
                    {formatNairaFromKobo(finalPriceKobo)}
                  </span>
                </div>
              </div>

              {!hasSufficientBalance && rawAmountKobo > 0 && (
                <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-800 dark:text-amber-300">
                  Insufficient balance. You need {formatNairaFromKobo(finalPriceKobo - walletBalanceKobo)} more.
                </div>
              )}

              <Button
                type="button"
                variant="primary"
                size="lg"
                disabled={!canProceed || loadingProducts}
                onClick={() => setShowConfirmModal(true)}
                className="w-full text-sm font-semibold"
              >
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    <span>Proceed to Recharge</span>
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </>
                )}
              </Button>

              <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                <span>Instant automated fulfilment</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-6 shadow-2xl animate-in fade-in-50 zoom-in-95">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Confirm Airtime Recharge</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Please review the transaction details carefully before debiting your wallet.
            </p>

            <div className="my-5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Service:</span>
                <span className="font-semibold text-slate-900 dark:text-white">{selectedNetwork} Airtime VTU</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Phone Number:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">{phone}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Airtime Value:</span>
                <span className="font-mono text-slate-900 dark:text-white">{formatNairaFromKobo(rawAmountKobo)}</span>
              </div>
              <div className="flex justify-between text-[#16A36A]">
                <span>Platform Discount:</span>
                <span className="font-mono font-semibold">-{formatNairaFromKobo(discountKobo)}</span>
              </div>
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2 flex justify-between items-baseline font-bold">
                <span className="text-slate-900 dark:text-white">Wallet Debit:</span>
                <span className="font-mono text-lg text-[#287BFF]">{formatNairaFromKobo(finalPriceKobo)}</span>
              </div>
            </div>

            <div className="flex gap-3">
              <Button
                variant="outline"
                className="flex-1"
                disabled={submitting}
                onClick={() => setShowConfirmModal(false)}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                className="flex-1 font-semibold"
                disabled={submitting}
                onClick={handlePurchase}
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirm & Pay'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Success Receipt Modal */}
      {receipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-6 shadow-2xl text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h3 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">Recharge Successful</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Your line has been credited instantly.
            </p>

            <div className="my-5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 text-left space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Order Ref:</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">{receipt.reference}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Operator Ref:</span>
                <span className="font-mono text-slate-900 dark:text-white">{receipt.operatorRef ?? 'VTU-OK'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Recipient Phone:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">{receipt.phone}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Amount Paid:</span>
                <span className="font-mono font-bold text-[#287BFF]">{formatNairaFromKobo(receipt.unitPriceKobo)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Date:</span>
                <span className="text-slate-700 dark:text-slate-300">
                  {new Date(receipt.createdAt).toLocaleString()}
                </span>
              </div>
            </div>

            <div className="flex gap-3">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => {
                  setReceipt(null);
                  setPhone('');
                }}
              >
                New Recharge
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
