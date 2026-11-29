'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Eye,
  EyeOff,
  History,
  Plus,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { formatNairaFromKobo } from '@/lib/utils/currency';
import { AccountRole } from '@/types/domain';
import { cn } from '@/lib/utils/cn';

export interface FintechBalanceCardProps {
  readonly isAuthenticated: boolean;
  readonly userRole: AccountRole | null;
  readonly availableBalanceKobo: number | null;
  readonly resellerApprovalStatus?: 'PENDING' | 'APPROVED' | 'SUSPENDED' | null;
  readonly todaysEarningsKobo?: number | null;
}

export function FintechBalanceCard({
  isAuthenticated,
  userRole,
  availableBalanceKobo,
  resellerApprovalStatus = null,
  todaysEarningsKobo = null,
}: FintechBalanceCardProps) {
  const [hidden, setHidden] = useState(false);

  if (!isAuthenticated || userRole === null) {
    return (
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#101D3A] via-[#172F62] to-[#1D3E84] p-6 text-white shadow-xl border border-white/10">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#E8F0FF]/85">DATARA NGN Wallet</p>
            <p className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Instant Nigerian Data &amp; Digital Wallet
            </p>
          </div>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-[#E8F0FF]">
            <Wallet className="h-5 w-5" aria-hidden="true" />
          </div>
        </div>

        <p className="mt-3 max-w-xl text-xs leading-relaxed text-[#E8F0FF]/80 sm:text-sm">
          Create a free account to fund your Naira wallet via Paystack, lock in transparent bundle
          rates across MTN, Airtel, Glo &amp; 9mobile, or apply for wholesale reseller pricing.
        </p>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <Link
            href="/register"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-[#287BFF] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#1B65E0] whitespace-nowrap"
          >
            <span>Create Account</span>
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/login"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/15 whitespace-nowrap"
          >
            <span>Sign In</span>
          </Link>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/10 pt-3 text-[11px] text-[#E8F0FF]/75">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-[#16A36A]" aria-hidden="true" />
            Double-entry kobo ledger
          </span>
          <span aria-hidden="true">·</span>
          <span>Paystack Test Mode deposits</span>
        </div>
      </div>
    );
  }

  const addMoneyHref =
    userRole === AccountRole.ADMIN
      ? '/admin/payments'
      : userRole === AccountRole.RESELLER
        ? '/reseller'
        : '/dashboard/wallet';

  const historyHref =
    userRole === AccountRole.ADMIN
      ? '/admin/orders'
      : userRole === AccountRole.RESELLER
        ? '/reseller/transactions'
        : '/dashboard/transactions';

  const showResellerEarnings =
    userRole === AccountRole.RESELLER &&
    resellerApprovalStatus === 'APPROVED' &&
    typeof todaysEarningsKobo === 'number';

  const balanceLabel =
    availableBalanceKobo !== null ? formatNairaFromKobo(availableBalanceKobo) : '₦0.00';

  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#101D3A] via-[#172F62] to-[#1D3E84] p-5 sm:p-6 text-white shadow-xl border border-white/10">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[#E8F0FF]/85">Available Balance</span>
          <button
            type="button"
            onClick={() => setHidden((prev) => !prev)}
            aria-label={hidden ? 'Show wallet balance' : 'Hide wallet balance'}
            aria-pressed={hidden}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-[#E8F0FF] transition-colors hover:bg-white/20 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#287BFF]"
          >
            {hidden ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <Link
          href={historyHref}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-medium text-[#E8F0FF] transition-colors hover:bg-white/10 whitespace-nowrap"
        >
          <History className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Transactions</span>
        </Link>
      </div>

      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-3xl font-extrabold tracking-tight text-white tabular-nums sm:text-4xl">
            {hidden ? '₦ ••••••' : balanceLabel}
          </p>
          {showResellerEarnings ? (
            <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-emerald-300">
              <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Today&apos;s Earnings:</span>
              <span className="font-mono font-semibold tabular-nums">
                {hidden ? '₦ ••••' : formatNairaFromKobo(todaysEarningsKobo)}
              </span>
            </div>
          ) : null}
        </div>

        <Link
          href={addMoneyHref}
          className={cn(
            'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-[#287BFF] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#1B65E0] whitespace-nowrap shrink-0',
          )}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{userRole === AccountRole.ADMIN ? 'Payments Console' : 'Add Money'}</span>
        </Link>
      </div>
    </div>
  );
}
