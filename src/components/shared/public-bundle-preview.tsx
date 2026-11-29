'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Layers } from 'lucide-react';
import { PREVIEW_DATA_BUNDLES } from '@/modules/catalogue';
import { formatDataAllowance, formatNairaFromKobo } from '@/lib/utils/currency';
import { NetworkCode } from '@/types/domain';
import { cn } from '@/lib/utils/cn';
import { NetworkLogo } from '@/components/ui/network-logo';

type NetworkFilter = 'ALL' | NetworkCode;
type TierMode = 'RETAIL' | 'RESELLER';

export interface PublicPreviewBundleItem {
  readonly id: string;
  readonly network: NetworkCode;
  readonly name: string;
  readonly allowanceMb: number;
  readonly validityDays: number;
  readonly retailPriceKobo: number;
  readonly resellerPriceKobo: number | null;
}

const FILTER_OPTIONS: readonly { label: string; value: NetworkFilter }[] = [
  { label: 'All Networks', value: 'ALL' },
  { label: 'MTN', value: NetworkCode.MTN },
  { label: 'Airtel', value: NetworkCode.AIRTEL },
  { label: 'Glo', value: NetworkCode.GLO },
  { label: '9mobile', value: NetworkCode.NINE_MOBILE },
];

export function PublicBundlePreview({
  liveBundles = [],
}: {
  liveBundles?: readonly PublicPreviewBundleItem[];
}) {
  const [networkFilter, setNetworkFilter] = useState<NetworkFilter>('ALL');
  const [tierMode, setTierMode] = useState<TierMode>('RETAIL');

  const usingLiveCatalogue = liveBundles.length > 0;
  const sourceBundles: readonly PublicPreviewBundleItem[] = usingLiveCatalogue
    ? liveBundles
    : PREVIEW_DATA_BUNDLES;

  const filteredBundles =
    networkFilter === 'ALL'
      ? sourceBundles
      : sourceBundles.filter((bundle) => bundle.network === networkFilter);

  const visibleBundles = filteredBundles.slice(0, 8);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Filter bundles by Nigerian mobile network"
          className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1 border border-slate-200/80 dark:border-slate-700/80"
        >
          {FILTER_OPTIONS.map((option) => {
            const isSelected = networkFilter === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setNetworkFilter(option.value)}
                className={cn(
                  'min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer',
                  isSelected
                    ? 'bg-white dark:bg-[#101D3A] text-[#101D3A] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#101D3A] dark:hover:text-white',
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <div
          role="tablist"
          aria-label="Preview price tier"
          className="inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1 border border-slate-200/80 dark:border-slate-700/80 self-start sm:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tierMode === 'RETAIL'}
            onClick={() => setTierMode('RETAIL')}
            className={cn(
              'min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer',
              tierMode === 'RETAIL'
                ? 'bg-[#101D3A] dark:bg-[#287BFF] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-[#101D3A] dark:hover:text-white',
            )}
          >
            Retail Price Book
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tierMode === 'RESELLER'}
            onClick={() => setTierMode('RESELLER')}
            className={cn(
              'min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer',
              tierMode === 'RESELLER'
                ? 'bg-[#101D3A] dark:bg-[#287BFF] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-[#101D3A] dark:hover:text-white',
            )}
          >
            Reseller Price Book
          </button>
        </div>
      </div>

      {visibleBundles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-6 text-center text-sm text-slate-600 dark:text-slate-300">
          No packages are currently filtered under this network. Select &quot;All Networks&quot; or
          open the customer portal catalogue.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {visibleBundles.map((bundle) => {
            const displayPriceKobo =
              tierMode === 'RETAIL'
                ? bundle.retailPriceKobo
                : (bundle.resellerPriceKobo ?? bundle.retailPriceKobo);

            const targetHref =
              tierMode === 'RETAIL'
                ? `/dashboard/buy-data?network=${encodeURIComponent(bundle.network)}`
                : `/reseller/buy-data?network=${encodeURIComponent(bundle.network)}`;

            return (
              <div
                key={bundle.id}
                className="group relative flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 sm:p-5 shadow-xs transition-all duration-150 hover:border-[#287BFF]/45 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <NetworkLogo network={bundle.network} size="sm" variant="icon" />
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {bundle.validityDays} Days
                    </span>
                  </div>

                  <div className="mt-3.5">
                    <div className="font-mono text-xl sm:text-2xl font-bold tracking-tight text-[#101D3A] dark:text-white tabular-nums">
                      {formatDataAllowance(bundle.allowanceMb)}
                    </div>
                    <p className="mt-1 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 line-clamp-1">
                      {bundle.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      4G / 5G Nigerian Data
                    </p>
                  </div>
                </div>

                <div className="mt-4 border-t border-slate-100 dark:border-slate-800/80 pt-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {tierMode === 'RETAIL'
                        ? 'Retail'
                        : bundle.resellerPriceKobo !== null
                          ? 'Wholesale'
                          : 'Approved Tier'}
                    </span>
                    <div className="font-mono text-base sm:text-lg font-bold text-[#101D3A] dark:text-white tabular-nums">
                      {tierMode === 'RESELLER' && bundle.resellerPriceKobo === null
                        ? 'Reseller Only'
                        : formatNairaFromKobo(displayPriceKobo)}
                    </div>
                  </div>

                  <Link
                    href={targetHref}
                    className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-[#101D3A] dark:text-white transition-colors group-hover:bg-[#287BFF] group-hover:text-white whitespace-nowrap"
                  >
                    <span>{tierMode === 'RETAIL' ? 'Select Plan' : 'Wholesale Portal'}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/40 p-4 text-xs text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-2">
          <Check className="h-4 w-4 text-[#16A36A] shrink-0" aria-hidden="true" />
          <span>MTN, Airtel, Glo &amp; 9mobile supported in Nigerian Naira (NGN).</span>
        </div>
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#287BFF] shrink-0" aria-hidden="true" />
          <span>
            {usingLiveCatalogue
              ? 'Live database catalogue rates'
              : 'Illustrative preview rates — live bundles publish via Admin Console'}
          </span>
        </div>
      </div>
    </div>
  );
}
