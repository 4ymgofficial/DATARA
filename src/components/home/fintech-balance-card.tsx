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
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#101D3A] to-[#172F62] p-5 text-white shadow-lg border border-white/10">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#93C5FD]">DATARA NGN Wallet</p>
            <p className="font-display text-lg font-bold tracking-tight text-white">
              One Wallet for Every Digital Service
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#93C5FD]">
            <Wallet className="h-5 w-5" aria-hidden="true" />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-[#16A36A]" aria-hidden="true" />
            Double-entry kobo ledger
          </span>
          <span aria-hidden="true">·</span>
          <span>Verified Paystack deposits</span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <Link
            href="/register"
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#287BFF] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1B65E0] whitespace-nowrap"
          >
            <span>Get Started</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <Link
            href="/login"
            className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-white/20 bg-white/5 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10 whitespace-nowrap"
          >
            Sign In
          </Link>
        </div>
      </div>
    );
  }

  const addMoneyHref =
    userRole === AccountRole.ADMIN
      ? '/admin/payments'
      : userRole === AccountRole.RESELLER
        ? '/reseller/wallet'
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
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#101D3A] to-[#172F62] p-5 text-white shadow-lg border border-white/10">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-300">Available Balance</span>
          <button
            type="button"
            onClick={() => setHidden((prev) => !prev)}
            aria-label={hidden ? 'Show wallet balance' : 'Hide wallet balance'}
            aria-pressed={hidden}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-slate-200 transition-colors hover:bg-white/20 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#287BFF]"
          >
            {hidden ? (
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>

        <Link
          href={historyHref}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 whitespace-nowrap"
        >
          <History className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Transactions</span>
        </Link>
      </div>

      <div className="mt-2.5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-2xl font-bold tracking-tight text-white tabular-nums sm:text-3xl">
            {hidden ? '₦ ••••••' : balanceLabel}
          </p>
          {showResellerEarnings ? (
            <div className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-emerald-300">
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
            'inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#287BFF] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1B65E0] whitespace-nowrap shrink-0',
          )}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{userRole === AccountRole.ADMIN ? 'Payments Console' : 'Fund Wallet'}</span>
        </Link>
      </div>
    </div>
  );
}
