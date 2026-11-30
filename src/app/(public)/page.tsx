import Link from 'next/link';
import { and, eq, gte, sql } from 'drizzle-orm';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Gift,
  Layers,
  Lock,
  PhoneCall,
  Receipt,
  ShieldCheck,
  Smartphone,
  TrendingUp,
  Tv,
  Wallet,
  Zap,
} from 'lucide-react';
import { brandConfig } from '@/config/brand';
import { getServerSessionContext } from '@/lib/security/auth-guards';
import { resolveHomeRouteForRole } from '@/lib/security/rbac';
import { getDbOrNull, isDatabaseConfigured } from '@/services/database/client';
import { resellerCommissions } from '@/services/database/schema';
import { getCustomerWalletSummary } from '@/services/wallet/ledger-service';
import { getPublicOrCustomerCatalogue } from '@/services/catalogue/catalogue-service';
import {
  PublicBundlePreview,
  type PublicPreviewBundleItem,
} from '@/components/shared/public-bundle-preview';
import { HeroShowcase } from '@/components/home/hero-showcase';
import { FintechBalanceCard } from '@/components/home/fintech-balance-card';
import { NetworkLogo, NETWORK_METADATA } from '@/components/ui/network-logo';
import { SectionHeader } from '@/components/ui/page-header';
import { buttonClassName } from '@/components/ui/button';
import { AccountRole } from '@/types/domain';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const sessionCtx = await getServerSessionContext();
  const dbReady = isDatabaseConfigured();

  let availableBalanceKobo: number | null = null;
  let todaysEarningsKobo: number | null = null;

  if (sessionCtx && dbReady) {
    try {
      const walletSummary = await getCustomerWalletSummary(sessionCtx.userId, { limit: 1 });
      availableBalanceKobo = walletSummary.wallet.availableBalanceKobo;

      const db = getDbOrNull();
      if (
        db &&
        sessionCtx.role === AccountRole.RESELLER &&
        sessionCtx.resellerApprovalStatus === 'APPROVED'
      ) {
        const startOfDay = new Date();
        startOfDay.setUTCHours(0, 0, 0, 0);
        const [earningsRow] = await db
          .select({
            totalKobo: sql<string>`COALESCE(SUM(${resellerCommissions.commissionKobo}), 0)`,
            rowCount: sql<string>`COUNT(*)`,
          })
          .from(resellerCommissions)
          .where(
            and(
              eq(resellerCommissions.resellerUserId, sessionCtx.userId),
              gte(resellerCommissions.createdAt, startOfDay),
            ),
          );
        if (Number(earningsRow?.rowCount ?? 0) > 0) {
          todaysEarningsKobo = Number(earningsRow?.totalKobo ?? 0);
        }
      }
    } catch {
      availableBalanceKobo = null;
    }
  }

  const networkCountMap = new Map<string, number>();
  let liveBundles: PublicPreviewBundleItem[] = [];

  if (dbReady) {
    try {
      const catalogue = await getPublicOrCustomerCatalogue({
        page: 1,
        pageSize: 20,
        network: 'ALL',
        category: 'ALL',
        featured: 'ALL',
        q: '',
      });

      for (const net of catalogue.networks) {
        networkCountMap.set(net.code, net.bundleCount);
      }

      liveBundles = catalogue.bundles
        .filter((b) => b.isActive)
        .map((b) => ({
          id: b.id,
          network: b.networkCode,
          name: b.name,
          allowanceMb: b.allowanceMb,
          validityDays: b.validityDays,
          retailPriceKobo: b.quote.finalPriceKobo,
          resellerPriceKobo: null,
        }));
    } catch {
      liveBundles = [];
    }
  }

  const isApprovedReseller =
    sessionCtx?.role === AccountRole.RESELLER && sessionCtx.resellerApprovalStatus === 'APPROVED';

  const buyDataHref = isApprovedReseller ? '/reseller/buy-data' : '/dashboard/buy-data';
  const airtimeHref = isApprovedReseller ? '/reseller/airtime' : '/dashboard/airtime';
  const billsHref = isApprovedReseller ? '/reseller/bills' : '/dashboard/bills';
  const digitalHref = isApprovedReseller ? '/reseller/digital-products' : '/dashboard/digital-products';
  const primaryCtaHref = sessionCtx ? resolveHomeRouteForRole(sessionCtx.role) : '/register';
  const primaryCtaLabel = sessionCtx ? 'Open Your Portal' : 'Get Started';

  const ecosystemServices = [
    {
      title: 'Mobile Data Bundles',
      description: 'SME, Corporate Gifting, and Direct bundles across MTN, Airtel, Glo & 9mobile.',
      href: buyDataHref,
      icon: Smartphone,
      meta: 'All 4 Networks',
    },
    {
      title: 'Airtime VTU',
      description: 'Instant Naira airtime top-ups with transparent retail and reseller discount pricing.',
      href: airtimeHref,
      icon: PhoneCall,
      meta: 'Direct Top-Up',
    },
    {
      title: 'Electricity Bills',
      description: 'Prepaid meter validation and instant token generation across Nigerian DisCos.',
      href: billsHref,
      icon: Zap,
      meta: 'Prepaid & Postpaid',
    },
    {
      title: 'Cable TV Renewals',
      description: 'Renew DStv, GOtv, and StarTimes bouquets directly from your single NGN wallet.',
      href: billsHref,
      icon: Tv,
      meta: 'Bouquet Renewals',
    },
    {
      title: 'Gift Cards & Gaming',
      description: 'Verified digital store cards and gaming top-ups delivered with traceable order IDs.',
      href: digitalHref,
      icon: Gift,
      meta: 'Digital Vouchers',
    },
    {
      title: 'Business & Bulk',
      description: 'Manage team beneficiaries, daily spending caps, and audited batch data disbursements.',
      href: '/dashboard/business',
      icon: Building2,
      meta: 'Team Controls',
    },
  ] as const;

  const workflowSteps = [
    {
      step: '01',
      title: 'Create Your Account',
      description: 'Register in seconds as an everyday customer or apply for a wholesale reseller profile.',
    },
    {
      step: '02',
      title: 'Fund One NGN Wallet',
      description: 'Add Naira securely through verified Paystack checkout with instant ledger settlement.',
    },
    {
      step: '03',
      title: 'Choose Any Service',
      description: 'Select data, airtime, electricity, Cable TV, or digital products with clear pricing.',
    },
    {
      step: '04',
      title: 'Track Every Order',
      description: 'Receive real-time fulfilment status, immutable receipts, and automatic reversal protection.',
    },
  ] as const;

  return (
    <div className="pb-16">
      {/* 1. Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#0B142C]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-40 h-96 bg-[radial-gradient(ellipse_at_top,rgba(40,123,255,0.09)_0%,transparent_65%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(40,123,255,0.16)_0%,transparent_65%)]"
        />

        <div className="relative mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Hero Copy & CTAs */}
            <div className="space-y-6 lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-lg border border-[#287BFF]/20 bg-[#E8F0FF]/70 dark:bg-[#172F62]/60 px-3 py-1.5 text-xs font-semibold text-[#172F62] dark:text-[#93C5FD]">
                <span>{brandConfig.name}</span>
                <span aria-hidden="true">·</span>
                <span>Nigerian Digital Utility &amp; Wallet Platform</span>
              </div>

              <h1 className="font-display text-3xl font-bold tracking-tight text-[#101D3A] dark:text-white sm:text-4xl lg:text-[46px] lg:leading-[1.12] text-balance">
                Your Digital World. Connected with {brandConfig.name}.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
                Purchase mobile data, airtime, electricity tokens, Cable TV renewals, and digital
                vouchers from one unified Naira wallet — built with financial-grade precision for
                everyday buyers and wholesale resellers.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href={primaryCtaHref}
                  className={buttonClassName({ variant: 'primary', size: 'lg' })}
                >
                  <span>{primaryCtaLabel}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/services"
                  className={buttonClassName({ variant: 'outline', size: 'lg' })}
                >
                  Explore Services
                </Link>
              </div>

              {sessionCtx ? (
                <div className="pt-2 max-w-lg">
                  <FintechBalanceCard
                    isAuthenticated
                    userRole={sessionCtx.role}
                    availableBalanceKobo={availableBalanceKobo}
                    resellerApprovalStatus={sessionCtx.resellerApprovalStatus}
                    todaysEarningsKobo={todaysEarningsKobo}
                  />
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#16A36A]" aria-hidden="true" />
                    Single NGN Wallet
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#16A36A]" aria-hidden="true" />
                    Paystack Verified Deposits
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#16A36A]" aria-hidden="true" />
                    Retail &amp; Reseller Tiers
                  </span>
                </div>
              )}
            </div>

            {/* Transparent 16:6 PNG Animated Hero Illustration */}
            <div className="lg:col-span-6">
              <HeroShowcase />
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-20 px-4 pt-14 sm:px-6 sm:pt-16 lg:px-8">
        {/* 2. Trusted Network & Service Highlights */}
        <section aria-label="Supported Nigerian Mobile Networks" className="space-y-6">
          <SectionHeader
            eyebrow="Connectivity Coverage"
            title="Direct Support Across All Major Nigerian Networks"
            description="Select an operator to browse active data bundles and transparent NGN pricing."
            action={
              <Link
                href={buyDataHref}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#287BFF] hover:underline whitespace-nowrap"
              >
                <span>Open Full Catalogue</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            }
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(NETWORK_METADATA).map(([key, net]) => {
              const activeCount = networkCountMap.get(net.code) ?? 0;
              return (
                <Link
                  key={key}
                  href={`${buyDataHref}?network=${encodeURIComponent(net.code)}`}
                  className="group flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-5 shadow-[0_1px_2px_0_rgba(16,29,58,0.04)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#287BFF]/50 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <NetworkLogo network={net.code} size="md" variant="icon" />
                      <span className="font-mono text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                        {activeCount > 0 ? `${activeCount} plans` : net.code}
                      </span>
                    </div>
                    <h3 className="mt-4 font-display text-base font-semibold text-[#101D3A] dark:text-white">
                      {net.name}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400 line-clamp-2">
                      {net.description}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-3 text-xs">
                    <span className="font-mono font-semibold text-[#101D3A] dark:text-slate-200 tabular-nums">
                      {net.popularAllowance} · {net.popularPrice}
                    </span>
                    <ArrowRight
                      className="h-3.5 w-3.5 text-[#287BFF] transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* 3. What DATARA Offers — Unified Architecture */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-6 sm:p-10 shadow-[0_1px_2px_0_rgba(16,29,58,0.04)]">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="space-y-3 lg:col-span-5">
              <p className="text-xs font-semibold tracking-wide text-[#287BFF] dark:text-[#60A5FA]">
                Unified Platform
              </p>
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#101D3A] dark:text-white sm:text-3xl">
                One Account. One Wallet. Every Digital Essential.
              </h2>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {brandConfig.name} consolidates mobile data, airtime, utility bills, and wholesale
                distribution into one coherent financial architecture — no fragmented balances or
                disjointed checkout flows.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#101D3A] dark:text-white">
                  <Wallet className="h-4 w-4 text-[#287BFF]" aria-hidden="true" />
                  <span>Single Naira Wallet</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Fund once via Paystack and pay effortlessly across all data, airtime, bill, and
                  digital product categories.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#101D3A] dark:text-white">
                  <Receipt className="h-4 w-4 text-[#287BFF]" aria-hidden="true" />
                  <span>Unified Order History</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Every purchase generates a traceable reference, fulfilment log, and clear wallet
                  ledger settlement.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#101D3A] dark:text-white">
                  <TrendingUp className="h-4 w-4 text-[#287BFF]" aria-hidden="true" />
                  <span>Server-Authoritative Pricing</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Retail and wholesale tier rates are calculated server-side in integer kobo with
                  zero hidden fees.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#101D3A] dark:text-white">
                  <ShieldCheck className="h-4 w-4 text-[#287BFF]" aria-hidden="true" />
                  <span>Built-In Support &amp; Alerts</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Real-time in-app notifications and linked order dispute tickets keep every
                  transaction transparent.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Data & Airtime Purchase Services (Interactive Catalogue Matrix) */}
        <section id="catalogue" className="scroll-mt-20 space-y-6">
          <SectionHeader
            eyebrow="Data &amp; Airtime Catalogue"
            title="Browse Transparent Bundle Pricing"
            description="Filter by Nigerian mobile network and compare Retail and Reseller price books."
            action={
              <Link
                href={sessionCtx ? buyDataHref : '/register'}
                className={buttonClassName({ variant: 'outline', size: 'sm' })}
              >
                <span>{sessionCtx ? 'Verify Live Quote' : 'Create Free Account'}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
          />

          <PublicBundlePreview liveBundles={liveBundles} />
        </section>

        {/* 5. Digital Services Ecosystem */}
        <section className="space-y-6">
          <SectionHeader
            eyebrow="Multi-Service Ecosystem"
            title="Digital Services Built for Everyday Speed"
            description="Access every utility category from one consistent checkout experience."
          />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ecosystemServices.map((svc) => {
              const Icon = svc.icon;
              return (
                <Link
                  key={svc.title}
                  href={svc.href}
                  className="group flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-5 shadow-[0_1px_2px_0_rgba(16,29,58,0.04)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#287BFF]/50 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F0FF] dark:bg-[#172F62] text-[#287BFF] dark:text-[#60A5FA]">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {svc.meta}
                      </span>
                    </div>
                    <h3 className="mt-4 font-display text-base font-semibold text-[#101D3A] dark:text-white">
                      {svc.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {svc.description}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-[#287BFF]">
                    <span>Open Service</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* 6. Customer & Reseller Benefits */}
        <section className="space-y-6">
          <SectionHeader
            eyebrow="Designed for Growth"
            title="Built for Everyday Buyers &amp; Wholesale Resellers"
            description="Role-isolated workspaces tailored to personal utility payments or commercial data distribution."
          />

          <div className="grid gap-6 md:grid-cols-2">
            {/* Customer Card */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-6 sm:p-8 shadow-[0_1px_2px_0_rgba(16,29,58,0.04)]">
              <div className="space-y-4">
                <span className="inline-flex rounded-md bg-[#E8F0FF] dark:bg-[#172F62] px-2.5 py-1 text-xs font-semibold text-[#172F62] dark:text-[#93C5FD]">
                  Customer Workspace
                </span>
                <h3 className="font-display text-xl font-bold text-[#101D3A] dark:text-white">
                  Effortless Personal &amp; Team Connectivity
                </h3>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  Keep your lines, meters, and entertainment subscriptions active from a clean,
                  dependable personal dashboard.
                </p>
                <ul className="space-y-2.5 pt-1 text-sm text-slate-700 dark:text-slate-200">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A36A]" aria-hidden="true" />
                    <span>Single NGN wallet with instant Paystack deposits</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A36A]" aria-hidden="true" />
                    <span>Instant mobile data, airtime VTU, electricity &amp; Cable TV</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A36A]" aria-hidden="true" />
                    <span>Business bulk purchasing, beneficiary lists &amp; referral rewards</span>
                  </li>
                </ul>
              </div>

              <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800">
                <Link
                  href={sessionCtx?.role === AccountRole.CUSTOMER ? '/dashboard' : '/register'}
                  className={buttonClassName({ variant: 'outline', size: 'md' })}
                >
                  <span>
                    {sessionCtx?.role === AccountRole.CUSTOMER
                      ? 'Open Customer Portal'
                      : 'Create Customer Account'}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>

            {/* Reseller Card */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#1E3566] bg-gradient-to-br from-[#101D3A] to-[#172F62] p-6 sm:p-8 text-white shadow-lg">
              <div className="space-y-4">
                <span className="inline-flex rounded-md bg-white/10 px-2.5 py-1 text-xs font-semibold text-[#93C5FD]">
                  Wholesale Reseller Tier
                </span>
                <h3 className="font-display text-xl font-bold text-white">
                  Scale a Digital Data &amp; Utility Business
                </h3>
                <p className="text-sm leading-relaxed text-slate-200">
                  Unlock administrator-approved wholesale pricing, downstream customer tracking, and
                  a shareable DATARA-hosted storefront.
                </p>
                <ul className="space-y-2.5 pt-1 text-sm text-slate-100">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#60A5FA]" aria-hidden="true" />
                    <span>Approval-gated Standard, Wholesale Plus &amp; Enterprise tiers</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#60A5FA]" aria-hidden="true" />
                    <span>Real unit-margin spread tracking and commission settlements</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#60A5FA]" aria-hidden="true" />
                    <span>Customizable public storefront URL &amp; shareable product links</span>
                  </li>
                </ul>
              </div>

              <div className="mt-6 pt-5 border-t border-white/10">
                <Link
                  href={sessionCtx?.role === AccountRole.RESELLER ? '/reseller' : '/register'}
                  className={buttonClassName({ variant: 'primary', size: 'md' })}
                >
                  <span>
                    {sessionCtx?.role === AccountRole.RESELLER
                      ? 'Open Reseller Portal'
                      : 'Apply as a Reseller'}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 7. How DATARA Works */}
        <section className="space-y-6">
          <SectionHeader
            eyebrow="Simple Workflow"
            title="How DATARA Works"
            description="From account creation to verified delivery in four structured steps."
          />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {workflowSteps.map((item) => (
              <div
                key={item.step}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-5 shadow-[0_1px_2px_0_rgba(16,29,58,0.04)]"
              >
                <span className="font-mono text-xs font-bold text-[#287BFF] dark:text-[#60A5FA]">
                  STEP {item.step}
                </span>
                <h3 className="mt-3 font-display text-base font-semibold text-[#101D3A] dark:text-white">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 8. Why Customers Trust DATARA */}
        <section className="space-y-6">
          <SectionHeader
            eyebrow="Security &amp; Reliability"
            title="Financial Engineering You Can Rely On"
            description="Every balance, payment, and fulfilment attempt is backed by auditable server-side safeguards."
          />

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-5 shadow-[0_1px_2px_0_rgba(16,29,58,0.04)] space-y-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F0FF] dark:bg-[#172F62] text-[#287BFF] dark:text-[#60A5FA]">
                <Lock className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="font-display text-base font-semibold text-[#101D3A] dark:text-white">
                Double-Entry Kobo Ledger
              </h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                All wallet credits, order debits, and refunds execute in PostgreSQL integer kobo
                with atomic row locks and immutable ledger lines.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-5 shadow-[0_1px_2px_0_rgba(16,29,58,0.04)] space-y-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F0FF] dark:bg-[#172F62] text-[#287BFF] dark:text-[#60A5FA]">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="font-display text-base font-semibold text-[#101D3A] dark:text-white">
                Verified Paystack Settlement
              </h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Every funding reference is verified server-to-server against Paystack alongside
                HMAC-SHA512 webhook validation to eliminate duplicate credits.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-5 shadow-[0_1px_2px_0_rgba(16,29,58,0.04)] space-y-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F0FF] dark:bg-[#172F62] text-[#287BFF] dark:text-[#60A5FA]">
                <Layers className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="font-display text-base font-semibold text-[#101D3A] dark:text-white">
                Role-Isolated Workspaces
              </h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Customers, approved Resellers, and Administrators operate inside strictly guarded
                portals with complete audit trails.
              </p>
            </div>
          </div>
        </section>

        {/* 9. Final CTA Section */}
        <section className="overflow-hidden rounded-2xl border border-[#1E3566] bg-[#101D3A] px-6 py-10 text-white shadow-lg sm:px-10 sm:py-12">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#93C5FD]">
                Ready to Start
              </p>
              <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Connect Your Everyday &amp; Business Utilities Today.
              </h2>
              <p className="text-sm text-slate-300">
                Create your free {brandConfig.name} account, fund your wallet in Naira, and access
                every service from one unified platform.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href={primaryCtaHref}
                className={buttonClassName({ variant: 'primary', size: 'lg' })}
              >
                <span>{primaryCtaLabel}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/services"
                className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-white/25 bg-white/5 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/10 whitespace-nowrap"
              >
                Explore Services
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
