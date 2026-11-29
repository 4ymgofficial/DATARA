import Link from 'next/link';
import { ArrowRight, PhoneCall, Smartphone } from 'lucide-react';
import { brandConfig } from '@/config/brand';
import { SUPPORTED_NETWORKS } from '@/config/app';
import { Card, CardContent } from '@/components/ui/card';
import { StatusIndicator } from '@/components/ui/status-badge';
import { buttonClassName } from '@/components/ui/button';
import { PublicBundlePreview } from '@/components/shared/public-bundle-preview';
import { NetworkLogo } from '@/components/ui/network-logo';

export const metadata = {
  title: 'Services & Catalogue',
};

export default function ServicesPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-3xl space-y-3">
        <p className="text-xs font-semibold text-[#287BFF]">{brandConfig.name} Services</p>
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#101D3A] dark:text-white sm:text-4xl text-balance">
          Nigerian Mobile Data &amp; Digital Connectivity
        </h1>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
          {brandConfig.name} delivers retail bundles and wholesale data allocation across all four
          major Nigerian mobile networks with integer-kobo settlement and server-authoritative pricing.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {SUPPORTED_NETWORKS.map((network) => (
          <Card key={network.code} className="hover:border-[#287BFF]/40 transition-all">
            <CardContent className="space-y-3 p-5">
              <div className="flex items-center justify-between gap-2">
                <NetworkLogo network={network.code} size="md" variant="icon" />
                <StatusIndicator tone="success" label="Active" />
              </div>
              <h2 className="font-display text-base font-bold text-[#101D3A] dark:text-white">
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

      <section id="airtime" className="scroll-mt-20 grid gap-5 md:grid-cols-2">
        <Card>
          <CardContent className="space-y-3 p-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F0FF] dark:bg-[#172F62] text-[#287BFF]">
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="font-display text-lg font-bold text-[#101D3A] dark:text-white">
              Mobile Data Bundles
            </h2>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Browse SME, Corporate Gifting, Gifting, and Direct Data plans with server-calculated
              retail and reseller tier pricing in Naira (₦).
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-3 p-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
              <PhoneCall className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="font-display text-lg font-bold text-[#101D3A] dark:text-white">
              Direct Airtime Top-Up (Supplier Phase)
            </h2>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Direct airtime VTU routing for MTN, Airtel, Glo, and 9mobile activates once upstream
              telecom supplier adapters go live in the fulfilment phase.
            </p>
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
