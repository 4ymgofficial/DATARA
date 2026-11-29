'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Zap,
  Tv,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Wallet,
  Copy,
  Check,
  Search,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button, buttonClassName } from '@/components/ui/button';
import { Input, FormField, Select } from '@/components/ui/input';
import { formatNairaFromKobo } from '@/lib/utils/currency';
import { useRequestIdempotencyKey, useServiceCheckoutData } from '@/lib/service-checkout-client';
import {
  SERVICE_FULFILMENT_AVAILABLE,
  SERVICE_FULFILMENT_UNAVAILABLE_MESSAGE,
} from '@/services/fulfilment/service-capabilities';

const DISCOS = [
  { code: 'IKEDC', name: 'Ikeja Electric (IKEDC)' },
  { code: 'EKEDC', name: 'Eko Electricity (EKEDC)' },
  { code: 'AEDC', name: 'Abuja Electricity (AEDC)' },
  { code: 'IBEDC', name: 'Ibadan Electricity (IBEDC)' },
  { code: 'PHED', name: 'Port Harcourt Electric (PHED)' },
  { code: 'EEDC', name: 'Enugu Electricity (EEDC)' },
  { code: 'KEDCO', name: 'Kano Electricity (KEDCO)' },
  { code: 'JED', name: 'Jos Electricity (JED)' },
];

const TV_PROVIDERS = [
  { code: 'DSTV', name: 'DStv' },
  { code: 'GOTV', name: 'GOtv' },
  { code: 'STARTIMES', name: 'StarTimes' },
];

export function BillsPurchaseClient({
  portalRole = 'customer',
  initialWalletBalanceKobo = 0,
}: {
  portalRole?: 'customer' | 'reseller';
  initialWalletBalanceKobo?: number;
}) {
  const isReseller = portalRole === 'reseller';
  const [activeTab, setActiveTab] = useState<'ELECTRICITY' | 'TV'>('ELECTRICITY');
  const {
    products,
    walletBalanceKobo,
    setWalletBalanceKobo,
    isLoading: loading,
    errorMessage: catalogueErrorMessage,
  } = useServiceCheckoutData(undefined, initialWalletBalanceKobo);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Electricity Form State
  const [discoCode, setDiscoCode] = useState('IKEDC');
  const [meterType, setMeterType] = useState<'PREPAID' | 'POSTPAID'>('PREPAID');
  const [meterNumber, setMeterNumber] = useState('');
  const [meterAmountNaira, setMeterAmountNaira] = useState<number | ''>('');
  const [verifyingMeter, setVerifyingMeter] = useState(false);
  const [verifiedMeterData, setVerifiedMeterData] = useState<{
    customerName: string;
    address: string;
    meterNumber: string;
  } | null>(null);

  // TV Form State
  const [tvProviderCode, setTvProviderCode] = useState('DSTV');
  const [smartcardNumber, setSmartcardNumber] = useState('');
  const [selectedBouquetId, setSelectedBouquetId] = useState<string>('');
  const [verifyingTv, setVerifyingTv] = useState(false);
  const [verifiedTvData, setVerifiedTvData] = useState<{
    customerName: string;
    status: string;
    smartcardNumber: string;
  } | null>(null);

  // Submitting & Receipt State
  const [submitting, setSubmitting] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);
  const [receipt, setReceipt] = useState<{
    reference: string;
    productName: string;
    recipientIdentifier: string;
    amountKobo: number;
    token?: string;
    units?: string;
    tariff?: string;
    serviceDetails?: Record<string, unknown>;
    createdAt: string;
  } | null>(null);

  // Filter TV Bouquets for selected provider
  const availableBouquets = products.filter(
    (p) => p.category === 'TV' && p.providerCode === tvProviderCode,
  );

  const activeBouquet =
    availableBouquets.find((bouquet) => bouquet.id === selectedBouquetId) ?? availableBouquets[0];
  const visibleErrorMessage = errorMessage ?? catalogueErrorMessage;
  const { getKey: getMeterIdempotencyKey, resetKey: resetMeterIdempotencyKey } =
    useRequestIdempotencyKey(
      'MTR',
      `${discoCode}|${meterType}|${meterNumber.trim()}|${meterAmountNaira}`,
    );
  const { getKey: getTvIdempotencyKey, resetKey: resetTvIdempotencyKey } =
    useRequestIdempotencyKey(
      'TV',
      `${tvProviderCode}|${smartcardNumber.trim()}|${activeBouquet?.id ?? ''}`,
    );

  // Meter Verification
  const handleVerifyMeter = async () => {
    if (!SERVICE_FULFILMENT_AVAILABLE) {
      setErrorMessage(SERVICE_FULFILMENT_UNAVAILABLE_MESSAGE);
      return;
    }
    if (!meterNumber || meterNumber.trim().length < 9) {
      setErrorMessage('Please enter a valid meter number before verifying.');
      return;
    }
    setVerifyingMeter(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/services/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceType: 'ELECTRICITY',
          providerCode: discoCode,
          identifier: meterNumber.trim(),
          meterType,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? 'Meter verification failed.');
      }
      setVerifiedMeterData({
        customerName: json.data.customerName,
        address: json.data.address,
        meterNumber: json.data.meterNumber,
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to verify meter.');
      setVerifiedMeterData(null);
    } finally {
      setVerifyingMeter(false);
    }
  };

  // TV Verification
  const handleVerifyTv = async () => {
    if (!SERVICE_FULFILMENT_AVAILABLE) {
      setErrorMessage(SERVICE_FULFILMENT_UNAVAILABLE_MESSAGE);
      return;
    }
    if (!smartcardNumber || smartcardNumber.trim().length < 9) {
      setErrorMessage('Please enter a valid smartcard or IUC number.');
      return;
    }
    setVerifyingTv(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/services/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceType: 'TV',
          providerCode: tvProviderCode,
          identifier: smartcardNumber.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? 'Smartcard verification failed.');
      }
      setVerifiedTvData({
        customerName: json.data.customerName,
        status: json.data.status,
        smartcardNumber: json.data.smartcardNumber,
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to verify smartcard.');
      setVerifiedTvData(null);
    } finally {
      setVerifyingTv(false);
    }
  };

  // Electricity Purchase
  const handlePurchaseElectricity = async () => {
    if (!SERVICE_FULFILMENT_AVAILABLE) {
      setErrorMessage(SERVICE_FULFILMENT_UNAVAILABLE_MESSAGE);
      return;
    }
    if (!verifiedMeterData || verifiedMeterData.meterNumber !== meterNumber.trim()) {
      setErrorMessage('Verify this meter with the provider before purchasing.');
      return;
    }
    const rawKobo = typeof meterAmountNaira === 'number' ? meterAmountNaira * 100 : 0;
    if (rawKobo < 50000) {
      setErrorMessage('Minimum electricity payment is ₦500.');
      return;
    }
    const discoProduct = products.find(
      (p) => p.category === 'ELECTRICITY' && p.providerCode === discoCode,
    );
    if (!discoProduct) {
      setErrorMessage('Selected distribution company is not available.');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const idempotencyKey = getMeterIdempotencyKey();
      const res = await fetch('/api/services/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: discoProduct.id,
          rawAmountKobo: rawKobo,
          recipientIdentifier: meterNumber.trim(),
          idempotencyKey,
          serviceDetails: {
            discoCode,
            meterType,
            customerName: verifiedMeterData.customerName,
            address: verifiedMeterData.address,
          },
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? 'Payment failed.');
      }

      const ord = json.data.order;
      if (typeof json.data.walletBalanceAfterKobo === 'number') {
        setWalletBalanceKobo(json.data.walletBalanceAfterKobo);
      }
      resetMeterIdempotencyKey();

      setReceipt({
        reference: ord.reference,
        productName: `${discoCode} Electricity (${meterType})`,
        recipientIdentifier: ord.recipientIdentifier ?? meterNumber,
        amountKobo: ord.unitPriceKobo,
        token: ord.serviceDetails?.token as string | undefined,
        units: ord.serviceDetails?.units as string | undefined,
        tariff: ord.serviceDetails?.tariffRate as string | undefined,
        serviceDetails: ord.serviceDetails,
        createdAt: ord.completedAt ?? ord.createdAt,
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Transaction failed.');
    } finally {
      setSubmitting(false);
    }
  };

  // TV Purchase
  const handlePurchaseTv = async () => {
    if (!SERVICE_FULFILMENT_AVAILABLE) {
      setErrorMessage(SERVICE_FULFILMENT_UNAVAILABLE_MESSAGE);
      return;
    }
    if (!verifiedTvData || verifiedTvData.smartcardNumber !== smartcardNumber.trim()) {
      setErrorMessage('Verify this account with the provider before purchasing.');
      return;
    }
    if (!activeBouquet) return;
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const idempotencyKey = getTvIdempotencyKey();
      const res = await fetch('/api/services/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: activeBouquet.id,
          recipientIdentifier: smartcardNumber.trim(),
          idempotencyKey,
          serviceDetails: {
            providerCode: tvProviderCode,
            bouquetName: activeBouquet.name,
            customerName: verifiedTvData.customerName,
          },
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? 'TV subscription failed.');
      }

      const ord = json.data.order;
      if (typeof json.data.walletBalanceAfterKobo === 'number') {
        setWalletBalanceKobo(json.data.walletBalanceAfterKobo);
      }
      resetTvIdempotencyKey();

      setReceipt({
        reference: ord.reference,
        productName: ord.productName ?? activeBouquet.name,
        recipientIdentifier: ord.recipientIdentifier ?? smartcardNumber,
        amountKobo: ord.unitPriceKobo,
        serviceDetails: ord.serviceDetails,
        createdAt: ord.completedAt ?? ord.createdAt,
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Subscription failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const copyToken = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedToken(true);
    setTimeout(() => setCopiedToken(false), 2500);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-5">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101D3A] dark:text-white">
            {isReseller ? 'Wholesale Utility & Cable TV' : 'Electricity & Cable TV Subscriptions'}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Utility and TV catalogue with provider availability shown before checkout.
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
            setActiveTab('ELECTRICITY');
            setErrorMessage(null);
          }}
          className={`flex items-center gap-2 px-5 py-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'ELECTRICITY'
              ? 'border-[#287BFF] text-[#287BFF]'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Zap className="h-4 w-4" />
          <span>Electricity Bills</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('TV');
            setErrorMessage(null);
          }}
          className={`flex items-center gap-2 px-5 py-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'TV'
              ? 'border-[#287BFF] text-[#287BFF]'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Tv className="h-4 w-4" />
          <span>Cable TV Subscriptions</span>
        </button>
      </div>

      {!SERVICE_FULFILMENT_AVAILABLE && (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {SERVICE_FULFILMENT_UNAVAILABLE_MESSAGE}
        </div>
      )}

      {visibleErrorMessage && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-4 text-xs text-[#DC4545] dark:text-red-400">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{visibleErrorMessage}</span>
        </div>
      )}

      {/* TAB 1: ELECTRICITY */}
      {activeTab === 'ELECTRICITY' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Recharge Electricity Meter</CardTitle>
                <CardDescription>Support for all licensed Nigerian Distribution Companies (DisCos).</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField id="disco-select" label="Select Distribution Company (DisCo)" required>
                  <Select
                    value={discoCode}
                    onChange={(e) => {
                      setDiscoCode(e.target.value);
                      setVerifiedMeterData(null);
                    }}
                  >
                    {DISCOS.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.name}
                      </option>
                    ))}
                  </Select>
                </FormField>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setMeterType('PREPAID');
                      setVerifiedMeterData(null);
                    }}
                    className={`py-3 px-4 rounded-xl border text-xs font-semibold text-center transition-colors cursor-pointer ${
                      meterType === 'PREPAID'
                        ? 'border-[#287BFF] bg-blue-50 dark:bg-blue-950/40 text-[#287BFF] ring-1 ring-[#287BFF]'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Prepaid (Token Generation)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMeterType('POSTPAID');
                      setVerifiedMeterData(null);
                    }}
                    className={`py-3 px-4 rounded-xl border text-xs font-semibold text-center transition-colors cursor-pointer ${
                      meterType === 'POSTPAID'
                        ? 'border-[#287BFF] bg-blue-50 dark:bg-blue-950/40 text-[#287BFF] ring-1 ring-[#287BFF]'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Postpaid (Bill Settlement)
                  </button>
                </div>

                <FormField id="meter-number" label="Meter Number" required>
                  <div className="flex gap-2">
                    <Input
                      type="text"
                      placeholder="e.g. 01234567890"
                      value={meterNumber}
                      onChange={(e) => {
                        setMeterNumber(e.target.value);
                        setVerifiedMeterData(null);
                      }}
                      className="font-mono text-sm"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleVerifyMeter}
                      disabled={!SERVICE_FULFILMENT_AVAILABLE || verifyingMeter || !meterNumber}
                      className="shrink-0"
                    >
                      {verifyingMeter ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Verify'}
                    </Button>
                  </div>
                </FormField>

                {/* Verified Customer Card */}
                {verifiedMeterData && (
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/30 p-3.5 space-y-1.5 text-xs">
                    <div className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300 font-semibold">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Account Verified</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1 text-slate-700 dark:text-slate-300">
                      <div>
                        <span className="text-slate-500 block text-[11px]">Customer Name:</span>
                        <span className="font-semibold">{verifiedMeterData.customerName}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[11px]">Meter:</span>
                        <span className="font-mono">{verifiedMeterData.meterNumber}</span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-slate-500 block text-[11px]">Address:</span>
                        <span>{verifiedMeterData.address}</span>
                      </div>
                    </div>
                  </div>
                )}

                <FormField id="meter-amount" label="Recharge Amount (₦500 – ₦200,000)" required>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3 flex items-center font-bold text-slate-400">
                      ₦
                    </span>
                    <Input
                      type="number"
                      min={500}
                      max={200000}
                      step={100}
                      placeholder="Enter amount in Naira"
                      value={meterAmountNaira}
                      onChange={(e) =>
                        setMeterAmountNaira(e.target.value === '' ? '' : Number(e.target.value))
                      }
                      className="pl-8 font-mono text-sm"
                    />
                  </div>
                </FormField>
              </CardContent>
            </Card>
          </div>

          {/* Electricity Checkout Sidebar */}
          <div>
            <Card className="border-slate-200 dark:border-slate-800 shadow-xs sticky top-20">
              <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
                <CardTitle className="text-base">Payment Summary</CardTitle>
              </CardHeader>
              <CardContent className="pt-4 space-y-4 text-xs">
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Provider:</span>
                    <span className="font-semibold">{discoCode}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Type:</span>
                    <span className="font-semibold">{meterType}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Meter:</span>
                    <span className="font-mono">{meterNumber || '—'}</span>
                  </div>
                  <div className="border-t border-slate-100 dark:border-slate-800 pt-2 flex justify-between items-baseline">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">Total:</span>
                    <span className="font-mono text-2xl font-black text-[#287BFF]">
                      ₦{(typeof meterAmountNaira === 'number' ? meterAmountNaira : 0).toLocaleString()}
                    </span>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  disabled={
                    !SERVICE_FULFILMENT_AVAILABLE ||
                    submitting ||
                    !meterNumber ||
                    typeof meterAmountNaira !== 'number' ||
                    meterAmountNaira < 500 ||
                    walletBalanceKobo < meterAmountNaira * 100
                  }
                  onClick={handlePurchaseElectricity}
                  className="w-full text-sm font-semibold"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Generating Token...
                    </>
                  ) : (
                    'Pay Electricity'
                  )}
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: CABLE TV */}
      {activeTab === 'TV' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Renew Cable TV Subscription</CardTitle>
                <CardDescription>Choose a TV provider and available bouquet.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  {TV_PROVIDERS.map((tv) => (
                    <button
                      key={tv.code}
                      type="button"
                      onClick={() => {
                        setTvProviderCode(tv.code);
                        setVerifiedTvData(null);
                        setSelectedBouquetId('');
                      }}
                      className={`p-3 rounded-xl border text-center transition-colors cursor-pointer ${
                        tvProviderCode === tv.code
                          ? 'border-[#287BFF] bg-blue-50 dark:bg-blue-950/40 text-[#287BFF] ring-2 ring-[#287BFF]'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span className="block text-sm font-bold">{tv.name}</span>
                    </button>
                  ))}
                </div>

                <FormField id="smartcard-input" label="Smartcard / IUC Number" required>
                  <div className="flex gap-2">
                    <Input
                      type="text"
                      placeholder="e.g. 1023456789"
                      value={smartcardNumber}
                      onChange={(e) => {
                        setSmartcardNumber(e.target.value);
                        setVerifiedTvData(null);
                      }}
                      className="font-mono text-sm"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleVerifyTv}
                      disabled={!SERVICE_FULFILMENT_AVAILABLE || verifyingTv || !smartcardNumber}
                      className="shrink-0"
                    >
                      {verifyingTv ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Verify'}
                    </Button>
                  </div>
                </FormField>

                {/* Verified Decoder Card */}
                {verifiedTvData && (
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/30 p-3.5 space-y-1.5 text-xs">
                    <div className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300 font-semibold">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Smartcard Verified</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1 text-slate-700 dark:text-slate-300">
                      <div>
                        <span className="text-slate-500 block text-[11px]">Subscriber Name:</span>
                        <span className="font-semibold">{verifiedTvData.customerName}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[11px]">Status:</span>
                        <span className="font-semibold text-emerald-600">{verifiedTvData.status}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Bouquet Selection */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Select Bouquet Package
                  </label>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {availableBouquets.map((b) => {
                      const isSelected = activeBouquet?.id === b.id;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => setSelectedBouquetId(b.id)}
                          className={`flex flex-col justify-between p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-[#287BFF] bg-blue-50/50 dark:bg-blue-950/40 ring-1 ring-[#287BFF]'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] hover:border-slate-300'
                          }`}
                        >
                          <div>
                            <span className="block font-bold text-xs text-slate-900 dark:text-white">
                              {b.name}
                            </span>
                            <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                              {b.description}
                            </span>
                          </div>
                          <div className="mt-2 font-mono text-sm font-bold text-[#287BFF]">
                            {formatNairaFromKobo(b.fixedPriceKobo)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* TV Checkout Sidebar */}
          <div>
            <Card className="border-slate-200 dark:border-slate-800 shadow-xs sticky top-20">
              <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
                <CardTitle className="text-base">Subscription Summary</CardTitle>
              </CardHeader>
              <CardContent className="pt-4 space-y-4 text-xs">
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Provider:</span>
                    <span className="font-semibold">{tvProviderCode}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Smartcard:</span>
                    <span className="font-mono">{smartcardNumber || '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Bouquet:</span>
                    <span className="font-semibold text-right">{activeBouquet?.name ?? '—'}</span>
                  </div>
                  <div className="border-t border-slate-100 dark:border-slate-800 pt-2 flex justify-between items-baseline">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">Total:</span>
                    <span className="font-mono text-2xl font-black text-[#287BFF]">
                      {activeBouquet ? formatNairaFromKobo(activeBouquet.fixedPriceKobo) : '₦0'}
                    </span>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  disabled={
                    !SERVICE_FULFILMENT_AVAILABLE ||
                    submitting ||
                    !smartcardNumber ||
                    !activeBouquet ||
                    walletBalanceKobo < (activeBouquet?.fixedPriceKobo ?? 0)
                  }
                  onClick={handlePurchaseTv}
                  className="w-full text-sm font-semibold"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Activating Bouquet...
                    </>
                  ) : (
                    'Renew Subscription'
                  )}
                </Button>
              </CardContent>
            </Card>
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
            <h3 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">Transaction Successful</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {receipt.token
                ? 'Your prepaid electricity token is ready to load.'
                : 'Your bill payment has been processed and confirmed.'}
            </p>

            {/* Token Callout if Prepaid */}
            {receipt.token && (
              <div className="my-4 rounded-xl border-2 border-dashed border-[#287BFF] bg-blue-50/60 dark:bg-blue-950/40 p-4">
                <span className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Prepaid Meter Token
                </span>
                <div className="mt-2 font-mono text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-widest">
                  {receipt.token}
                </div>
                <div className="mt-2 flex items-center justify-center gap-3">
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    Units: {receipt.units ?? '42.5 kWh'}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyToken(receipt.token!)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#287BFF] hover:underline cursor-pointer"
                  >
                    {copiedToken ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedToken ? 'Copied!' : 'Copy Token'}</span>
                  </button>
                </div>
              </div>
            )}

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
                <span className="text-slate-500">Account / Meter:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {receipt.recipientIdentifier}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Amount Paid:</span>
                <span className="font-mono font-bold text-[#287BFF]">{formatNairaFromKobo(receipt.amountKobo)}</span>
              </div>
            </div>

            <div className="flex gap-3">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => {
                  setReceipt(null);
                  setVerifiedMeterData(null);
                  setVerifiedTvData(null);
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
