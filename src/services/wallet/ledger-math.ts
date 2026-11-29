/**
 * Pure Double-Entry Ledger Arithmetic & Payment Lifecycle Invariants
 *
 * Enforces integer-kobo precision, debit = credit balancing,
 * and strict state transitions without database coupling.
 */

import crypto from 'node:crypto';
import { LedgerDirection, PaymentStatus, type KoboAmount } from '@/types/domain';
import { assertIntegerKobo } from '@/lib/utils/currency';
import { ApplicationError } from '@/lib/security/errors';

export interface PostingLeg {
  readonly walletAccountId: string;
  readonly direction: LedgerDirection;
  readonly amountKobo: KoboAmount;
}

export function validateBalancedPostings(postings: readonly PostingLeg[]): {
  totalDebitsKobo: KoboAmount;
  totalCreditsKobo: KoboAmount;
} {
  if (postings.length < 2) {
    throw new ApplicationError(
      'INTERNAL_ERROR',
      'A double-entry ledger transaction requires at least two postings.',
      500,
    );
  }

  let totalDebitsKobo = 0;
  let totalCreditsKobo = 0;
  let hasDebit = false;
  let hasCredit = false;

  for (const leg of postings) {
    assertIntegerKobo(leg.amountKobo);
    if (leg.amountKobo <= 0) {
      throw new ApplicationError(
        'VALIDATION_ERROR',
        'Ledger posting amount must be greater than zero kobo.',
        400,
      );
    }

    if (leg.direction === LedgerDirection.DEBIT) {
      totalDebitsKobo += leg.amountKobo;
      hasDebit = true;
    } else if (leg.direction === LedgerDirection.CREDIT) {
      totalCreditsKobo += leg.amountKobo;
      hasCredit = true;
    }
  }

  if (!hasDebit || !hasCredit || totalDebitsKobo !== totalCreditsKobo) {
    throw new ApplicationError(
      'INTERNAL_ERROR',
      `Unbalanced double-entry ledger transaction: debits (${totalDebitsKobo}) != credits (${totalCreditsKobo}).`,
      500,
    );
  }

  return { totalDebitsKobo, totalCreditsKobo };
}

/**
 * Computes wallet balance strictly in integer kobo:
 * Net balance = sum(CREDIT) - sum(DEBIT).
 */
export function calculateAccountBalanceFromEntries(
  entries: ReadonlyArray<{
    readonly direction: LedgerDirection | 'DEBIT' | 'CREDIT';
    readonly amountKobo: KoboAmount;
  }>,
): KoboAmount {
  let balanceKobo = 0;
  for (const entry of entries) {
    assertIntegerKobo(entry.amountKobo);
    const dir = entry.direction as string;
    if (dir === 'CREDIT') {
      balanceKobo += entry.amountKobo;
    } else if (dir === 'DEBIT') {
      balanceKobo -= entry.amountKobo;
    }
  }
  return balanceKobo;
}

const ALLOWED_PAYMENT_TRANSITIONS: Record<PaymentStatus, readonly PaymentStatus[]> = {
  [PaymentStatus.INITIALIZED]: [
    PaymentStatus.PENDING,
    PaymentStatus.SUCCESSFUL,
    PaymentStatus.FAILED,
    PaymentStatus.ABANDONED,
  ],
  [PaymentStatus.PENDING]: [
    PaymentStatus.SUCCESSFUL,
    PaymentStatus.FAILED,
    PaymentStatus.ABANDONED,
  ],
  [PaymentStatus.SUCCESSFUL]: [PaymentStatus.REVERSED],
  [PaymentStatus.FAILED]: [],
  [PaymentStatus.ABANDONED]: [],
  [PaymentStatus.REVERSED]: [],
};

export function canTransitionPaymentStatus(
  current: PaymentStatus,
  next: PaymentStatus,
): boolean {
  if (current === next) return true;
  return ALLOWED_PAYMENT_TRANSITIONS[current].includes(next);
}

export function generateLedgerReference(prefix = 'PC-LDG'): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `${prefix}-${stamp}-${suffix}`;
}
