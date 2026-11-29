import Image from 'next/image';
import Link from 'next/link';
import { and, eq, gte, sql } from 'drizzle-orm';
import {
  ArrowRight,
  Bell,
  Headphones,
  History,
  Layers,
  Lock,
  PhoneCall,
  Plus,
  Radio,
  ShieldCheck,
  Smartphone,
  TrendingUp,
  Wifi,
} from 'lucide-react';
import infraImg from '@/assets/images/hero_fintech_infrastructure_1795717681339.jpg';
import merchantImg from '@/assets/images/lagos_merchant_workspace_1795717681330.jpg';
import { brandConfig } from '@/config/brand';
import { getServerSessionContext } from '@/lib/security/auth-guards';
import { resolveHomeRouteForRole } from '@/lib/security/rbac';
import { getDbOrNull, isDatabaseConfigured } from '@/services/database/client';
import { payments, resellerCommissions } from '@/services/database/schema';
import { getCustomerWalletSummary } from '@/services/wallet/ledger-service';
import { getPublicOrCustomerCatalogue } from '@/services/catalogue/catalogue-service';
import {
  PublicBundlePreview,
  type PublicPreviewBundleItem,
} from '@/components/shared/public-bundle-preview';
import { FintechBalanceCard } from '@/components/home/fintech-balance-card';
import { NetworkLogo, NETWORK_METADATA } from '@/components/ui/network-logo';
import { AccountRole, NetworkCode } from '@/types/domain';

export const dynamic = 'force-dynamic';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'DT';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

function getFirstName(name: string): string {
  const first = name.trim().split(/\s+/)[0];
  return first || 'Customer';
}

export default async function HomePage() {
  const sessionCtx = await getServerSessionContext();
  const dbReady = isDatabaseConfigured();

  let availableBalanceKobo: number | null = null;
  let pendingNotificationsCount = 0;
  let todaysEarningsKobo: number | null = null;

  if (sessionCtx && dbReady) {
    try {
      const walletSummary = await getCustomerWalletSummary(sessionCtx.userId, { limit: 1 });
      availableBalanceKobo = walletSummary.wallet.availableBalanceKobo;

      const db = getDbOrNull();
      if (db) {
        const [pendingRow] = await db
          .select({ total: sql<string>`COUNT(*)` })
          .from(payments)
          .where(
            and(
              eq(payments.userId, sessionCtx.userId),
              sql`${payments.status} IN ('INITIALIZED', 'PENDING')`,
            ),
          );
        pendingNotificationsCount = Number(pendingRow?.total ?? 0);

        if (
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

  const buyDataBaseHref =
    sessionCtx?.role === AccountRole.RESELLER && sessionCtx.resellerApprovalStatus === 'APPROVED'
      ? '/reseller/buy-data'
      : '/dashboard/buy-data';

  const walletHref =
    sessionCtx?.role === AccountRole.ADMIN
      ? '/admin/payments'
      : sessionCtx?.role === AccountRole.RESELLER
        ? '/reseller'
        : '/dashboard/wallet';

  const transactionsHref =
    sessionCtx?.role === AccountRole.ADMIN
      ? '/admin/orders'
      : sessionCtx?.role === AccountRole.RESELLER
        ? '/reseller/transactions'
        : '/dashboard/transactions';

  const supportHref = sessionCtx?.role === AccountRole.CUSTOMER ? '/dashboard/support' : '/contact';
  const notificationsHref =
    sessionCtx?.role === AccountRole.ADMIN
      ? '/admin/payments'
      : sessionCtx?.role === AccountRole.RESELLER
        ? '/reseller/transactions'
        : '/dashboard/transactions';

  const quickActions = [
    {
      label: 'Add Money',
      href: sessionCtx ? walletHref : '/register',
      icon: Plus,
      tone: 'bg-[#E8F0FF] dark:bg-[#172F62] text-[#287BFF] dark:text-[#60A5FA]',
    },
    {
      label: 'Buy Data',
      href: buyDataBaseHref,
      icon: Wifi,
      tone: 'bg-emerald-50 dark:bg-emerald-950/50 text-[#16A36A] dark:text-emerald-400',
    },
    {
      label: 'Buy Airtime',
      href: '/services#airtime',
      icon: PhoneCall,
      tone: 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400',
    },
    {
      label: 'History',
      href: sessionCtx ? transactionsHref : '/services#catalogue',
      icon: History,
      tone: 'bg-slate-100 dark:bg-slate-800 text-[#101D3A] dark:text-slate-200',
    },
  ] as const;

  const serviceCategories = [
    {
      title: 'Mobile Data',
      subtitle: 'SME, Corporate Gifting & Direct plans across all 4 Nigerian operators.',
      href: buyDataBaseHref,
      icon: Smartphone,
      meta: 'Live Catalogue',
    },
    {
      title: 'Airtime Top-Up',
      subtitle: 'Direct recharge routing prepared for MTN, Airtel, Glo & 9mobile.',
      href: '/services#airtime',
      icon: PhoneCall,
      meta: 'Upcoming Dispatch',
    },
    {
      title: 'Network Services',
      subtitle: 'Operator coverage lookup, prefix validation & live status checks.',
      href: '/services',
      icon: Radio,
      meta: '4 Operators',
    },
    {
      title: 'Reseller Wholesale',
      subtitle: 'Approval-gated wholesale rates, tier margins & buyer management.',
      href: '/reseller',
      icon: TrendingUp,
      meta: 'Wholesale Portal',
    },
  ] as const;

  return (
    <div className="space-y-12 pb-16 sm:space-y-16">
      {/* A + B: Mobile-First Fintech Greeting Bar, Wallet Balance Card & Desktop Showcase */}
      <section className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1730] pt-5 pb-10 sm:pt-8 sm:pb-14">
        <div className="mx-auto max-w-6xl space-y-6 px-4 sm:px-6 lg:px-8">
          {/* A. Top App Greeting & Utility Row */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            {sessionCtx ? (
              <div className="flex items-center gap-3">
                <Link
                  href={resolveHomeRouteForRole(sessionCtx.role)}
                  aria-label="Open account portal"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#101D3A] dark:bg-[#287BFF] text-sm font-bold text-white shadow-xs"
                >
                  {getInitials(sessionCtx.name)}
                </Link>
                <div>
                  <p className="font-display text-base font-bold text-[#101D3A] dark:text-white sm:text-lg">
                    Hi, {getFirstName(sessionCtx.name)}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {brandConfig.name} · {sessionCtx.role.toLowerCase()} workspace
                  </p>
                </div>
              </div>
            ) : (
              <div>
                <p className="text-xs font-semibold text-[#287BFF]">{brandConfig.name}</p>
                <p className="font-display text-base font-bold text-[#101D3A] dark:text-white sm:text-lg">
                  {brandConfig.tagline}
                </p>
              </div>
            )}

            <div className="flex items-center gap-2">
              <Link
                href={supportHref}
                aria-label="Help and support"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-3 py-2 text-xs font-medium text-[#101D3A] dark:text-slate-200 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Headphones className="h-4 w-4 text-[#287BFF]" aria-hidden="true" />
                <span>Support</span>
              </Link>

              {sessionCtx ? (
                <Link
                  href={notificationsHref}
                  aria-label={`Notifications (${pendingNotificationsCount} pending)`}
                  className="relative inline-flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 text-[#101D3A] dark:text-slate-200 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {pendingNotificationsCount > 0 ? (
                    <span className="absolute -top-1 -right-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#287BFF] px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                      {pendingNotificationsCount}
                    </span>
                  ) : null}
                </Link>
              ) : null}
            </div>
          </div>

          {/* B. Primary Hero Split: Wallet Card + Quick Actions (Left) & Visual Showcase (Right) */}
          <div className="grid items-stretch gap-6 lg:grid-cols-12 lg:gap-8">
            <div className="flex flex-col justify-between space-y-5 lg:col-span-7">
              {!sessionCtx ? (
                <div className="space-y-2.5">
                  <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#101D3A] dark:text-white sm:text-4xl lg:text-[42px] text-balance">
                    Nigerian Mobile Data &amp; NGN Wallet Commerce
                  </h1>
                  <p className="max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
                    Buy affordable MTN, Airtel, Glo, and 9mobile bundles with integer-kobo wallet
                    precision or unlock wholesale reseller tiers on {brandConfig.name}.
                  </p>
                </div>
              ) : null}

              <FintechBalanceCard
                isAuthenticated={Boolean(sessionCtx)}
                userRole={sessionCtx?.role ?? null}
                availableBalanceKobo={availableBalanceKobo}
                resellerApprovalStatus={sessionCtx?.resellerApprovalStatus ?? null}
                todaysEarningsKobo={todaysEarningsKobo}
              />

              {/* C. Quick Action 4-Column Grid */}
              <div
                aria-label="Quick actions"
                className="grid grid-cols-4 gap-2.5 sm:gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 sm:p-4"
              >
                {quickActions.map((action) => {
                  const Icon = action.icon;
                  return (
                    <Link
                      key={action.label}
                      href={action.href}
                      className="group flex min-h-[76px] flex-col items-center justify-center gap-2 rounded-xl bg-white dark:bg-[#101D3A] p-2.5 text-center border border-slate-200/80 dark:border-slate-800 shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-[#287BFF]/45"
                    >
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-xl transition-transform group-hover:scale-105 ${action.tone}`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="text-[11px] sm:text-xs font-semibold text-[#101D3A] dark:text-slate-100 whitespace-nowrap">
                        {action.label}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* Right Visual Showcase Column */}
            <div className="hidden lg:block lg:col-span-5">
              <div className="relative h-full min-h-[340px] w-full overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800 bg-[#101D3A] shadow-xl">
                <Image
                  src={infraImg}
                  alt="DATARA high-reliability telecom and financial settlement infrastructure"
                  fill
                  priority
                  referrerPolicy="no-referrer"
                  className="object-cover"
                  sizes="(max-width: 1024px) 100vw, 42vw"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#101D3A] via-[#101D3A]/45 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-6 space-y-2 text-white">
                  <p className="text-xs font-semibold text-[#93C5FD]">
                    {brandConfig.name} · Nigeria (NGN)
                  </p>
                  <p className="font-display text-xl font-bold leading-snug text-white">
                    {brandConfig.tagline}
                  </p>
                  <p className="text-xs leading-relaxed text-slate-200">
                    Double-entry kobo accounting, server-authoritative bundle quotes, and Paystack
                    test-mode funding across all four Nigerian telecoms.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* D. Network Selection Grid */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#287BFF]">Mobile Networks</p>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#101D3A] dark:text-white sm:text-3xl">
              Select a Nigerian Network
            </h2>
          </div>
          <Link
            href={buyDataBaseHref}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#287BFF] hover:underline whitespace-nowrap"
          >
            <span>Open Full Catalogue</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {Object.entries(NETWORK_METADATA).map(([key, net]) => {
            const activeCount = networkCountMap.get(net.code) ?? 0;
            return (
              <Link
                key={key}
                href={`${buyDataBaseHref}?network=${encodeURIComponent(net.code)}`}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 sm:p-5 shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:border-[#287BFF]/50 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <NetworkLogo network={net.code} size="md" variant="icon" />
                    <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      {activeCount > 0 ? `${activeCount} plans` : net.code}
                    </span>
                  </div>
                  <h3 className="mt-4 font-display text-base font-bold text-[#101D3A] dark:text-white">
                    {net.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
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

      {/* E. Digital Services Grid */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mb-6 space-y-1">
          <p className="text-xs font-semibold text-[#287BFF]">Digital Services</p>
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#101D3A] dark:text-white sm:text-3xl">
            Built for Everyday &amp; Wholesale Connectivity
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {serviceCategories.map((svc) => {
            const Icon = svc.icon;
            return (
              <Link
                key={svc.title}
                href={svc.href}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 sm:p-5 shadow-xs transition-all duration-150 hover:border-[#287BFF]/45 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F0FF] dark:bg-[#172F62] text-[#287BFF] dark:text-[#60A5FA]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {svc.meta}
                    </span>
                  </div>
                  <h3 className="mt-4 font-display text-sm sm:text-base font-bold text-[#101D3A] dark:text-white">
                    {svc.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {svc.subtitle}
                  </p>
                </div>

                <div className="mt-4 flex items-center gap-1 text-xs font-semibold text-[#287BFF]">
                  <span>Explore</span>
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

      {/* F. Data Discovery Catalogue Grid */}
      <section id="catalogue" className="scroll-mt-20 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#287BFF]">Data Discovery</p>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#101D3A] dark:text-white sm:text-3xl">
              Browse Available Data Bundles
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Filter by network and switch between Retail and Reseller price books.
            </p>
          </div>
          <Link
            href={sessionCtx ? buyDataBaseHref : '/register'}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D3A] px-4 py-2 text-xs font-semibold text-[#101D3A] dark:text-white hover:border-[#287BFF]/45 whitespace-nowrap self-start sm:self-auto"
          >
            <span>{sessionCtx ? 'Verify Server Quote' : 'Create Free Account'}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <PublicBundlePreview liveBundles={liveBundles} />
      </section>

      {/* G. Reseller & Business Discovery Banner */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-[#101D3A] to-[#172F62] text-white shadow-xl">
          <div className="grid items-stretch lg:grid-cols-12">
            <div className="flex flex-col justify-center space-y-5 p-6 sm:p-10 lg:col-span-7">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#93C5FD]">
                  {brandConfig.name} Wholesale Reseller Tier
                </p>
                <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl text-balance">
                  Grow a Reliable Nigerian Data Distribution Business
                </h2>
                <p className="text-sm leading-relaxed text-slate-200">
                  Apply for an administrator-approved reseller profile to unlock tiered wholesale
                  rates, downstream customer management, and transparent kobo settlement records.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs text-slate-200">
                <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                  <p className="font-semibold text-white">Approval-Gated Tiers</p>
                  <p className="mt-1 text-slate-300">
                    Standard, Wholesale Plus, and Enterprise reseller pricing schedules.
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                  <p className="font-semibold text-white">Real Ledger Audits</p>
                  <p className="mt-1 text-slate-300">
                    Every wallet credit and reversal recorded immutably in integer kobo.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href={sessionCtx?.role === AccountRole.RESELLER ? '/reseller' : '/register'}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#287BFF] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1B65E0] whitespace-nowrap"
                >
                  <span>
                    {sessionCtx?.role === AccountRole.RESELLER
                      ? 'Open Reseller Portal'
                      : 'Register & Apply'}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/about"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/25 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/15 whitespace-nowrap"
                >
                  Architecture Overview
                </Link>
              </div>
            </div>

            <div className="relative min-h-[240px] lg:col-span-5">
              <Image
                src={merchantImg}
                alt="Nigerian digital merchant managing DATARA wholesale operations"
                fill
                referrerPolicy="no-referrer"
                className="object-cover"
                sizes="(max-width: 1024px) 100vw, 42vw"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#101D3A]/70 via-transparent to-transparent lg:bg-gradient-to-r lg:from-[#172F62]/40" />
            </div>
          </div>
        </div>
      </section>

      {/* H. Financial & Security Guarantees */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-5 shadow-xs space-y-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F0FF] dark:bg-[#172F62] text-[#287BFF] dark:text-[#60A5FA]">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="font-display text-base font-bold text-[#101D3A] dark:text-white">
              Double-Entry Kobo Ledger
            </h3>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              All balances and deposits settle in PostgreSQL integer kobo (`BIGINT`) with atomic
              row locks and immutable ledger lines.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-5 shadow-xs space-y-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F0FF] dark:bg-[#172F62] text-[#287BFF] dark:text-[#60A5FA]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="font-display text-base font-bold text-[#101D3A] dark:text-white">
              Verified Paystack Checkout
            </h3>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Every funding event is confirmed server-to-server via Paystack verification and
              HMAC-SHA512 signed webhook events.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-5 shadow-xs space-y-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F0FF] dark:bg-[#172F62] text-[#287BFF] dark:text-[#60A5FA]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="font-display text-base font-bold text-[#101D3A] dark:text-white">
              Role-Isolated Portals
            </h3>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Customers, approved Resellers, and Administrators each operate inside dedicated server-guarded
              workspaces.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
