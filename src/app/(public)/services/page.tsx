import Link from 'next/link';
import { ArrowRight, Gift, PhoneCall, Smartphone, Zap } from 'lucide-react';
import { brandConfig } from '@/config/brand';
import { SUPPORTED_NETWORKS } from '@/config/app';
import { Card, CardContent } from '@/components/ui/card';
import { StatusIndicator } from '@/components/ui/status-badge';
import { buttonClassName } from '@/components/ui/button';
import { PublicBundlePreview } from '@/components/shared/public-bundle-preview';
import { NetworkLogo } from '@/components/ui/network-logo';
import { PageHeader } from '@/components/ui/page-header';

export const metadata = {
  title: 'Services & Catalogue',
};

export default function ServicesPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 py-12 sm:px-6 lg:px-8">
      <PageHeader
        eyebrow={`${brandConfig.name} Digital Services`}
        title="Nigerian Mobile Data & Multi-Service Utility Platform"
        description={`${brandConfig.name} brings mobile data, airtime VTU, electricity tokens, Cable TV renewals, and digital vouchers together under one Naira wallet with integer-kobo precision.`}
        actions={
          <Link href="/register" className={buttonClassName({ variant: 'primary', size: 'md' })}>
            <span>Get Started</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {SUPPORTED_NETWORKS.map((network) => (
          <Card key={network.code} className="hover:border-[#287BFF]/45 transition-all">
            <CardContent className="space-y-3 p-5">
              <div className="flex items-center justify-between gap-2">
                <NetworkLogo network={network.code} size="md" variant="icon" />
                <StatusIndicator tone="success" label="Active" />
              </div>
              <h2 className="font-display text-base font-semibold text-[#101D3A] dark:text-white">
                {network.displayName}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Prefixes: {network.prefixes.slice(0, 4).join(', ')}
              </p>
              <div className="pt-1">
                <Link
                  href={`/dashboard/buy-data?network=${encodeURIComponent(network.code)}`}
                  className="inline-flex items-center text-xs font-semibold text-[#287BFF] hover:underline"
                >
                  <span>Select Network</span>
                  <ArrowRight className="ml-1 h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <section id="airtime" className="scroll-mt-20 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="space-y-3 p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F0FF] dark:bg-[#172F62] text-[#287BFF]">
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="font-display text-base font-semibold text-[#101D3A] dark:text-white">
              Mobile Data Bundles
            </h2>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              SME, Corporate Gifting, Gifting, and Direct Data plans with server-calculated retail
              and reseller tier pricing in Naira.
            </p>
            <Link
              href="/dashboard/buy-data"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#287BFF] hover:underline"
            >
              <span>Buy Data</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-3 p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F0FF] dark:bg-[#172F62] text-[#287BFF]">
              <PhoneCall className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="font-display text-base font-semibold text-[#101D3A] dark:text-white">
              Direct Airtime VTU
            </h2>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Instant airtime top-ups across MTN, Airtel, Glo, and 9mobile funded directly from your
              DATARA Naira wallet.
            </p>
            <Link
              href="/dashboard/airtime"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#287BFF] hover:underline"
            >
              <span>Buy Airtime</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-3 p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F0FF] dark:bg-[#172F62] text-[#287BFF]">
              <Zap className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="font-display text-base font-semibold text-[#101D3A] dark:text-white">
              Electricity &amp; Cable TV
            </h2>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Meter verification, prepaid electricity tokens, and DStv, GOtv, and StarTimes bouquet
              renewals in one flow.
            </p>
            <Link
              href="/dashboard/bills"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#287BFF] hover:underline"
            >
              <span>Pay Bills</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-3 p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F0FF] dark:bg-[#172F62] text-[#287BFF]">
              <Gift className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="font-display text-base font-semibold text-[#101D3A] dark:text-white">
              Gift Cards &amp; Gaming
            </h2>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Verified digital store vouchers and gaming top-ups with instant ledger-backed order
              tracking.
            </p>
            <Link
              href="/dashboard/digital-products"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#287BFF] hover:underline"
            >
              <span>Browse Vouchers</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </CardContent>
        </Card>
      </section>

      <section id="catalogue" className="scroll-mt-20 space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#101D3A] dark:text-white">
              Data Plan Price Matrix
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Authoritative rates for retail buyers and wholesale merchants.
            </p>
          </div>
          <Link href="/dashboard/buy-data" className={buttonClassName({ variant: 'primary', size: 'sm' })}>
            <span>Open Buy Data Portal</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <PublicBundlePreview />
      </section>
    </div>
  );
}
