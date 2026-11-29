'use client';

import { useState, type FormEvent } from 'react';
import { PREVIEW_DATA_BUNDLES } from '@/modules/catalogue';
import { formatDataAllowance, formatNairaFromKobo } from '@/lib/utils/currency';
import { dataPurchaseDraftSchema } from '@/lib/validation/schemas';
import { generateOrderReference } from '@/lib/security/idempotency';
import { NetworkCode, PaymentChannel } from '@/types/domain';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField, Input, Select } from '@/components/ui/input';
import { StatusIndicator } from '@/components/ui/status-badge';
import { cn } from '@/lib/utils/cn';

const NETWORK_TABS: readonly { label: string; value: NetworkCode }[] = [
  { label: 'MTN', value: NetworkCode.MTN },
  { label: 'Airtel', value: NetworkCode.AIRTEL },
  { label: 'Glo', value: NetworkCode.GLO },
  { label: '9mobile', value: NetworkCode.NINE_MOBILE },
];

export function BuyDataPreview({ pricingTier }: { pricingTier: 'retail' | 'reseller' }) {
  const [selectedNetwork, setSelectedNetwork] = useState<NetworkCode>(NetworkCode.MTN);
  const networkBundles = PREVIEW_DATA_BUNDLES.filter((b) => b.network === selectedNetwork);
  const [selectedSku, setSelectedSku] = useState<string>(networkBundles[0]?.sku ?? '');
  const [recipientPhone, setRecipientPhone] = useState('08030000101');
  const [paymentChannel, setPaymentChannel] = useState<PaymentChannel>(PaymentChannel.WALLET);
  const [phoneError, setPhoneError] = useState<string | undefined>(undefined);
  const [draftPreview, setDraftPreview] = useState<{
    reference: string;
    bundleName: string;
    amountKobo: number;
    recipientPhone: string;
  } | null>(null);

  const activeBundle =
    networkBundles.find((b) => b.sku === selectedSku) ?? networkBundles[0];

  const handleNetworkChange = (network: NetworkCode) => {
    setSelectedNetwork(network);
    const first = PREVIEW_DATA_BUNDLES.find((b) => b.network === network);
    setSelectedSku(first?.sku ?? '');
    setDraftPreview(null);
  };

  const handleValidateDraft = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!activeBundle) return;
    const reference = generateOrderReference('ORD');
    const parsed = dataPurchaseDraftSchema.safeParse({
      network: selectedNetwork,
      bundleSku: activeBundle.sku,
      recipientPhone,
      paymentChannel,
      idempotencyKey: `${reference}-${activeBundle.sku}`,
    });

    if (!parsed.success) {
      const phoneIssue = parsed.error.issues.find((i) => i.path[0] === 'recipientPhone');
      setPhoneError(phoneIssue?.message ?? 'Invalid input parameters');
      setDraftPreview(null);
      return;
    }

    setPhoneError(undefined);
    const priceKobo =
      pricingTier === 'reseller' ? activeBundle.resellerPriceKobo : activeBundle.retailPriceKobo;

    setDraftPreview({
      reference,
      bundleName: activeBundle.name,
      amountKobo: priceKobo,
      recipientPhone: parsed.data.recipientPhone,
    });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle>
            {pricingTier === 'reseller' ? 'Wholesale Bundle Checkout' : 'Mobile Data Checkout'}
          </CardTitle>
          <CardDescription>
            Select a Nigerian mobile network, data plan, and recipient MSISDN. Live payment and
            supplier dispatch are disabled in Phase 01.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleValidateDraft} noValidate className="space-y-6">
            <div className="space-y-2">
              <span className="text-sm font-medium text-[#101D3A]">Select Network</span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {NETWORK_TABS.map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => handleNetworkChange(tab.value)}
                    className={cn(
                      'min-h-[42px] rounded-lg border px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer',
                      selectedNetwork === tab.value
                        ? 'border-[#287BFF] bg-[#E8F0FF] text-[#172F62]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-sm font-medium text-[#101D3A]">
                Select Bundle ({pricingTier === 'reseller' ? 'Reseller Tier' : 'Retail Tier'})
              </span>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {networkBundles.map((bundle) => {
                  const unitPrice =
                    pricingTier === 'reseller' ? bundle.resellerPriceKobo : bundle.retailPriceKobo;
                  const isSelected = activeBundle?.sku === bundle.sku;
                  return (
                    <button
                      key={bundle.sku}
                      type="button"
                      onClick={() => {
                        setSelectedSku(bundle.sku);
                        setDraftPreview(null);
                      }}
                      className={cn(
                        'flex flex-col items-start justify-between rounded-lg border p-3.5 text-left transition-colors cursor-pointer',
                        isSelected
                          ? 'border-[#287BFF] bg-[#E8F0FF]/50'
                          : 'border-slate-200 bg-white hover:bg-slate-50',
                      )}
                    >
                      <span className="text-sm font-semibold text-[#101D3A]">{bundle.name}</span>
                      <div className="mt-2 flex w-full items-center justify-between text-xs text-slate-600">
                        <span>
                          {formatDataAllowance(bundle.allowanceMb)} · {bundle.validityDays}d
                        </span>
                        <span className="font-mono font-semibold text-[#101D3A] tabular-nums">
                          {formatNairaFromKobo(unitPrice)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <FormField
              id="recipient-phone"
              label="Recipient Mobile Number"
              required
              hint="11-digit Nigerian MSISDN (e.g. 08031234567)"
              error={phoneError}
            >
              <Input
                id="recipient-phone"
                type="tel"
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(e.target.value)}
                placeholder="08030000101"
              />
            </FormField>

            <FormField id="payment-channel" label="Planned Payment Method" required>
              <Select
                id="payment-channel"
                value={paymentChannel}
                onChange={(e) => setPaymentChannel(e.target.value as PaymentChannel)}
              >
                <option value={PaymentChannel.WALLET}>Wallet Balance (Phase 03)</option>
                <option value={PaymentChannel.PAYSTACK_TRANSFER}>Paystack Bank Transfer (Phase 03)</option>
                <option value={PaymentChannel.PAYSTACK_CARD}>Paystack Debit Card (Phase 03)</option>
              </Select>
            </FormField>

            <Button type="submit" variant="primary" fullWidth>
              Validate Order Draft (Preview Only)
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="lg:col-span-5 h-fit">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle>Order Summary</CardTitle>
            <StatusIndicator tone="info" label="Preview Mode" />
          </div>
          <CardDescription>Deterministic kobo calculation and reference preview.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          {activeBundle ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Network</span>
                <span className="font-medium text-[#101D3A]">{activeBundle.network}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Plan SKU</span>
                <span className="font-mono text-xs text-[#101D3A]">{activeBundle.sku}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Pricing Book</span>
                <span className="font-medium text-[#101D3A]">
                  {pricingTier === 'reseller' ? 'Wholesale Reseller' : 'Retail Customer'}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="font-medium text-[#101D3A]">Total Payable</span>
                <span className="font-mono text-lg font-semibold text-[#101D3A] tabular-nums">
                  {formatNairaFromKobo(
                    pricingTier === 'reseller'
                      ? activeBundle.resellerPriceKobo
                      : activeBundle.retailPriceKobo,
                  )}
                </span>
              </div>
            </div>
          ) : null}

          {draftPreview ? (
            <div
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-[#101D3A] space-y-1.5"
            >
              <p className="font-semibold text-[#16A36A]">Draft Validated — Not Dispatched</p>
              <p>Reference: <span className="font-mono">{draftPreview.reference}</span></p>
              <p>Recipient: <span className="font-mono">{draftPreview.recipientPhone}</span></p>
              <p className="text-slate-600">
                No funds were debited and no telecom supplier API was invoked.
              </p>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-slate-500">
              Submit the draft form to verify Zod phone validation and preview the generated
              idempotent order reference.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
