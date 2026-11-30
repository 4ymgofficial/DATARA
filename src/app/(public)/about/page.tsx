import Link from 'next/link';
import { ArrowRight, Cpu, ShieldCheck } from 'lucide-react';
import { brandConfig } from '@/config/brand';
import { Card, CardContent } from '@/components/ui/card';
import { buttonClassName } from '@/components/ui/button';

export const metadata = {
  title: 'About DATARA',
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-12 px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-3xl space-y-3">
        <p className="text-xs font-semibold text-[#287BFF]">About {brandConfig.name}</p>
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#101D3A] dark:text-white sm:text-4xl text-balance">
          {brandConfig.tagline}
        </h1>
        <p className="text-base leading-relaxed text-slate-600 dark:text-slate-300">
          {brandConfig.name} is a Nigerian digital connectivity and mobile data platform built to
          serve individual mobile buyers, wholesale resellers, and platform administrators in NGN (₦)
          with financial-grade precision.
        </p>
      </div>

      <div id="security" className="scroll-mt-20 grid gap-6 md:grid-cols-2">
        <Card>
          <CardContent className="space-y-3 p-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F0FF] dark:bg-[#172F62]/60 text-[#287BFF]">
              <Cpu className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="font-display text-lg font-bold text-[#101D3A] dark:text-white">
              Financial Engineering Discipline
            </h2>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Every monetary value is stored as integer kobo in PostgreSQL with an immutable
              double-entry ledger. Wallet deposits are authenticated via Paystack HMAC SHA-512
              signatures, preventing duplicate credits or rounding drift.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-3 p-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F0FF] dark:bg-[#172F62]/60 text-[#287BFF]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="font-display text-lg font-bold text-[#101D3A] dark:text-white">
              Role-Based Operational Security
            </h2>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Retail customers, wholesale resellers, and system administrators operate in isolated
              portals with strict server-side authentication guards and RBAC role checks.
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Link href="/services" className={buttonClassName({ variant: 'primary' })}>
          <span>Explore Services</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        <Link href="/contact" className={buttonClassName({ variant: 'outline' })}>
          Contact Support
        </Link>
      </div>
    </div>
  );
}
