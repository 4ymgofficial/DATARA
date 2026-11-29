/**
 * Double-Entry Financial Ledger, Wallet & Reconciliation Service
 *
 * Enforces:
 * - Strict integer kobo arithmetic (BIGINT).
 * - Atomic PostgreSQL transactions with deterministic row locking (FOR UPDATE).
 * - Immutable posted ledger transactions & entries (updates/deletes never performed).
 * - Balanced debits = credits before commit.
 * - Full wallet-to-ledger reconciliation and auditable reversal/adjustment flows.
 */

import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { getDb, type AppDatabase } from '@/services/database/client';
import {
  auditEvents,
  ledgerEntries,
  ledgerTransactions,
  payments,
  reconciliationRecords,
  walletAccounts,
} from '@/services/database/schema';
import { ApplicationError } from '@/lib/security/errors';
import { maskIpAddress } from '@/lib/security/audit';
import { assertIntegerKobo } from '@/lib/utils/currency';
import {
  AccountRole,
  LedgerDirection,
  PaymentStatus,
  WalletAccountType,
  type KoboAmount,
} from '@/types/domain';
import {
  generateLedgerReference,
  validateBalancedPostings,
  type PostingLeg,
} from './ledger-math';

type DbTransaction = Parameters<Parameters<AppDatabase['transaction']>[0]>[0];

export function customerWalletSystemKey(userId: string): string {
  return `USER:${userId}:CUSTOMER_WALLET`;
}

export function systemClearingKey(
  type: 'PAYMENT_GATEWAY_CLEARING' | 'PLATFORM_REVENUE' | 'SUPPLIER_CLEARING',
): string {
  return `SYSTEM:${type}`;
}

export async function ensureSystemWalletAccount(
  tx: DbTransaction,
  accountType:
    | WalletAccountType.PAYMENT_GATEWAY_CLEARING
    | WalletAccountType.PLATFORM_REVENUE
    | WalletAccountType.SUPPLIER_CLEARING,
) {
  const key = systemClearingKey(accountType);
  await tx
    .insert(walletAccounts)
    .values({
      ownerUserId: null,
      accountType,
      systemKey: key,
      currency: 'NGN',
      cachedBalanceKobo: 0,
    })
    .onConflictDoNothing({ target: walletAccounts.systemKey });

  const [account] = await tx
    .select()
    .from(walletAccounts)
    .where(eq(walletAccounts.systemKey, key))
    .limit(1);

  if (!account) {
    throw new ApplicationError('INTERNAL_ERROR', `Failed to resolve system account ${accountType}.`, 500);
  }
  return account;
}

export async function ensureCustomerWalletAccount(tx: DbTransaction, userId: string) {
  const key = customerWalletSystemKey(userId);
  await tx
    .insert(walletAccounts)
    .values({
      ownerUserId: userId,
      accountType: WalletAccountType.CUSTOMER_WALLET,
      systemKey: key,
      currency: 'NGN',
      cachedBalanceKobo: 0,
    })
    .onConflictDoNothing({ target: walletAccounts.systemKey });

  const [account] = await tx
    .select()
    .from(walletAccounts)
    .where(eq(walletAccounts.systemKey, key))
    .limit(1);

  if (!account) {
    throw new ApplicationError('INTERNAL_ERROR', 'Failed to resolve customer wallet account.', 500);
  }
  return account;
}

export interface PostDoubleEntryInput {
  readonly idempotencyKey: string;
  readonly category:
    | 'WALLET_FUNDING'
    | 'DATA_PURCHASE'
    | 'AIRTIME_PURCHASE'
    | 'BILL_PAYMENT'
    | 'DIGITAL_PURCHASE'
    | 'REVERSAL'
    | 'ADJUSTMENT';
  readonly description: string;
  readonly relatedPaymentId?: string | null;
  readonly relatedOrderId?: string | null;
  readonly reversalOfTransactionId?: string | null;
  readonly initiatedByUserId?: string | null;
  readonly reason?: string | null;
  readonly isTest?: boolean;
  readonly allowNegativeUserWallet?: boolean;
  readonly postings: readonly PostingLeg[];
}

export async function postDoubleEntryTransaction(tx: DbTransaction, input: PostDoubleEntryInput) {
  validateBalancedPostings(input.postings);

  const [existingTx] = await tx
    .select()
    .from(ledgerTransactions)
    .where(eq(ledgerTransactions.idempotencyKey, input.idempotencyKey))
    .limit(1);

  if (existingTx) {
    return { transaction: existingTx, alreadyPosted: true };
  }

  // Deterministic ascending UUID lock order prevents PostgreSQL deadlocks.
  const uniqueAccountIds = Array.from(new Set(input.postings.map((p) => p.walletAccountId))).sort();
  const lockedAccounts = await tx
    .select()
    .from(walletAccounts)
    .where(inArray(walletAccounts.id, uniqueAccountIds))
    .orderBy(walletAccounts.id)
    .for('update');

  if (lockedAccounts.length !== uniqueAccountIds.length) {
    throw new ApplicationError('NOT_FOUND', 'One or more target wallet accounts do not exist.', 404);
  }

  const accountMap = new Map(lockedAccounts.map((acc) => [acc.id, acc]));
  const runningBalanceMap = new Map<string, KoboAmount>(
    lockedAccounts.map((acc) => [acc.id, acc.cachedBalanceKobo]),
  );

  for (const leg of input.postings) {
    const account = accountMap.get(leg.walletAccountId);
    if (!account) {
      throw new ApplicationError('NOT_FOUND', 'Target wallet account missing during lock.', 404);
    }

    const currentBalance = runningBalanceMap.get(leg.walletAccountId) ?? 0;
    const nextBalance =
      leg.direction === LedgerDirection.CREDIT
        ? currentBalance + leg.amountKobo
        : currentBalance - leg.amountKobo;

    assertIntegerKobo(nextBalance);

    const isUserWallet =
      account.accountType === WalletAccountType.CUSTOMER_WALLET ||
      account.accountType === WalletAccountType.RESELLER_WALLET;

    if (account.isFrozen && isUserWallet && input.category !== 'REVERSAL') {
      throw new ApplicationError('FORBIDDEN', 'Wallet account is frozen.', 403);
    }

    if (
      isUserWallet &&
      leg.direction === LedgerDirection.DEBIT &&
      nextBalance < 0 &&
      !input.allowNegativeUserWallet
    ) {
      throw new ApplicationError(
        'CONFLICT',
        'Insufficient available wallet balance for this debit operation.',
        409,
      );
    }

    runningBalanceMap.set(leg.walletAccountId, nextBalance);
  }

  const [createdTx] = await tx
    .insert(ledgerTransactions)
    .values({
      reference: generateLedgerReference(),
      idempotencyKey: input.idempotencyKey,
      category: input.category,
      description: input.description,
      relatedPaymentId: input.relatedPaymentId ?? null,
      relatedOrderId: input.relatedOrderId ?? null,
      reversalOfTransactionId: input.reversalOfTransactionId ?? null,
      initiatedByUserId: input.initiatedByUserId ?? null,
      reason: input.reason ?? null,
      isTest: input.isTest ?? true,
    })
    .returning();

  const entryRunningMap = new Map<string, KoboAmount>(
    lockedAccounts.map((acc) => [acc.id, acc.cachedBalanceKobo]),
  );

  for (const leg of input.postings) {
    const prev = entryRunningMap.get(leg.walletAccountId) ?? 0;
    const next =
      leg.direction === LedgerDirection.CREDIT ? prev + leg.amountKobo : prev - leg.amountKobo;
    entryRunningMap.set(leg.walletAccountId, next);

    await tx.insert(ledgerEntries).values({
      ledgerTransactionId: createdTx.id,
      walletAccountId: leg.walletAccountId,
      direction: leg.direction,
      amountKobo: leg.amountKobo,
      balanceAfterKobo: next,
    });
  }

  for (const [accountId, finalBalanceKobo] of runningBalanceMap.entries()) {
    await tx
      .update(walletAccounts)
      .set({
        cachedBalanceKobo: finalBalanceKobo,
        updatedAt: new Date(),
      })
      .where(eq(walletAccounts.id, accountId));
  }

  return { transaction: createdTx, alreadyPosted: false };
}

export async function creditWalletFromVerifiedPayment(params: {
  readonly paymentId: string;
  readonly gatewayReference: string;
  readonly gatewayStatus: string;
  readonly gatewayResponseMessage: string | null;
  readonly channel: string;
  readonly feeKobo: KoboAmount;
  readonly verifiedAt: Date;
  readonly actorUserId: string | null;
  readonly actorRole: AccountRole | 'SYSTEM';
  readonly ipAddress?: string | null;
  readonly source: 'VERIFY_API' | 'WEBHOOK';
}) {
  assertIntegerKobo(params.feeKobo);
  const db = getDb();

  return db.transaction(async (tx) => {
    const [lockedPayment] = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, params.paymentId))
      .for('update');

    if (!lockedPayment) {
      throw new ApplicationError('NOT_FOUND', 'Payment record was not found.', 404);
    }

    if (lockedPayment.creditedAt || lockedPayment.status === PaymentStatus.SUCCESSFUL) {
      const customerWallet = await ensureCustomerWalletAccount(tx, lockedPayment.userId);
      return {
        alreadyCredited: true,
        payment: lockedPayment,
        walletBalanceKobo: customerWallet.cachedBalanceKobo,
        ledgerTransactionId: null as string | null,
      };
    }

    if (
      lockedPayment.status === PaymentStatus.REVERSED ||
      lockedPayment.status === PaymentStatus.FAILED ||
      lockedPayment.status === PaymentStatus.ABANDONED
    ) {
      throw new ApplicationError(
        'CONFLICT',
        `Payment ${lockedPayment.reference} is in terminal state ${lockedPayment.status} and cannot be credited.`,
        409,
      );
    }

    const customerWallet = await ensureCustomerWalletAccount(tx, lockedPayment.userId);
    const clearingAccount = await ensureSystemWalletAccount(
      tx,
      WalletAccountType.PAYMENT_GATEWAY_CLEARING,
    );

    const { transaction } = await postDoubleEntryTransaction(tx, {
      idempotencyKey: `WALLET_FUNDING:${lockedPayment.id}`,
      category: 'WALLET_FUNDING',
      description: `Paystack Test Wallet Funding (${lockedPayment.reference})`,
      relatedPaymentId: lockedPayment.id,
      initiatedByUserId: params.actorUserId ?? lockedPayment.userId,
      reason: `Verified via ${params.source}`,
      isTest: lockedPayment.paymentMode === 'TEST',
      postings: [
        {
          walletAccountId: clearingAccount.id,
          direction: LedgerDirection.DEBIT,
          amountKobo: lockedPayment.amountKobo,
        },
        {
          walletAccountId: customerWallet.id,
          direction: LedgerDirection.CREDIT,
          amountKobo: lockedPayment.amountKobo,
        },
      ],
    });

    const now = new Date();
    const [updatedPayment] = await tx
      .update(payments)
      .set({
        status: PaymentStatus.SUCCESSFUL,
        channel: params.channel,
        feeKobo: params.feeKobo,
        gatewayReference: params.gatewayReference,
        gatewayStatus: params.gatewayStatus,
        gatewayResponseMessage: params.gatewayResponseMessage,
        verifiedAt: params.verifiedAt,
        creditedAt: now,
        updatedAt: now,
      })
      .where(eq(payments.id, lockedPayment.id))
      .returning();

    const [refreshedWallet] = await tx
      .select()
      .from(walletAccounts)
      .where(eq(walletAccounts.id, customerWallet.id))
      .limit(1);

    await tx.insert(auditEvents).values({
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      action: 'WALLET_FUNDING_CREDITED',
      resourceType: 'Payment',
      resourceId: lockedPayment.id,
      ipAddressMasked: maskIpAddress(params.ipAddress),
      metadata: {
        reference: lockedPayment.reference,
        amountKobo: lockedPayment.amountKobo,
        source: params.source,
        ledgerTransactionId: transaction.id,
        paymentMode: lockedPayment.paymentMode,
      },
    });

    return {
      alreadyCredited: false,
      payment: updatedPayment,
      walletBalanceKobo: refreshedWallet?.cachedBalanceKobo ?? customerWallet.cachedBalanceKobo,
      ledgerTransactionId: transaction.id,
    };
  });
}

export async function reverseSuccessfulPayment(params: {
  readonly paymentId: string;
  readonly reason: string;
  readonly actorUserId: string | null;
  readonly actorRole: AccountRole | 'SYSTEM';
  readonly ipAddress?: string | null;
  readonly source: 'WEBHOOK' | 'ADMIN_REVERSAL';
}) {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [lockedPayment] = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, params.paymentId))
      .for('update');

    if (!lockedPayment) {
      throw new ApplicationError('NOT_FOUND', 'Payment record was not found.', 404);
    }

    if (lockedPayment.status === PaymentStatus.REVERSED || lockedPayment.reversedAt) {
      return {
        alreadyReversed: true,
        payment: lockedPayment,
      };
    }

    if (lockedPayment.status !== PaymentStatus.SUCCESSFUL || !lockedPayment.creditedAt) {
      throw new ApplicationError(
        'CONFLICT',
        `Payment ${lockedPayment.reference} has not been credited and cannot be reversed.`,
        409,
      );
    }

    const [originalTx] = await tx
      .select()
      .from(ledgerTransactions)
      .where(
        and(
          eq(ledgerTransactions.relatedPaymentId, lockedPayment.id),
          eq(ledgerTransactions.category, 'WALLET_FUNDING'),
        ),
      )
      .limit(1);

    if (!originalTx) {
      throw new ApplicationError(
        'INTERNAL_ERROR',
        'Original ledger transaction for payment was not found.',
        500,
      );
    }

    const customerWallet = await ensureCustomerWalletAccount(tx, lockedPayment.userId);
    const clearingAccount = await ensureSystemWalletAccount(
      tx,
      WalletAccountType.PAYMENT_GATEWAY_CLEARING,
    );

    const { transaction: reversalTx } = await postDoubleEntryTransaction(tx, {
      idempotencyKey: `REVERSAL:${lockedPayment.id}`,
      category: 'REVERSAL',
      description: `Reversal of ${lockedPayment.reference}: ${params.reason}`,
      relatedPaymentId: lockedPayment.id,
      reversalOfTransactionId: originalTx.id,
      initiatedByUserId: params.actorUserId,
      reason: params.reason,
      isTest: lockedPayment.paymentMode === 'TEST',
      postings: [
        {
          walletAccountId: customerWallet.id,
          direction: LedgerDirection.DEBIT,
          amountKobo: lockedPayment.amountKobo,
        },
        {
          walletAccountId: clearingAccount.id,
          direction: LedgerDirection.CREDIT,
          amountKobo: lockedPayment.amountKobo,
        },
      ],
    });

    const now = new Date();
    const [updatedPayment] = await tx
      .update(payments)
      .set({
        status: PaymentStatus.REVERSED,
        gatewayStatus: 'reversed',
        reversedAt: now,
        updatedAt: now,
      })
      .where(eq(payments.id, lockedPayment.id))
      .returning();

    await tx.insert(auditEvents).values({
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      action: 'WALLET_FUNDING_REVERSED',
      resourceType: 'Payment',
      resourceId: lockedPayment.id,
      ipAddressMasked: maskIpAddress(params.ipAddress),
      metadata: {
        reference: lockedPayment.reference,
        amountKobo: lockedPayment.amountKobo,
        reversalTransactionId: reversalTx.id,
        originalTransactionId: originalTx.id,
        source: params.source,
        reason: params.reason,
      },
    });

    return {
      alreadyReversed: false,
      payment: updatedPayment,
      reversalTransactionId: reversalTx.id,
    };
  });
}

export async function postAdminLedgerAdjustment(params: {
  readonly targetUserId: string;
  readonly adminUserId: string;
  readonly direction: LedgerDirection;
  readonly amountKobo: KoboAmount;
  readonly reason: string;
  readonly idempotencyKey: string;
  readonly ipAddress?: string | null;
}) {
  assertIntegerKobo(params.amountKobo);
  const db = getDb();

  return db.transaction(async (tx) => {
    const customerWallet = await ensureCustomerWalletAccount(tx, params.targetUserId);
    const revenueAccount = await ensureSystemWalletAccount(
      tx,
      WalletAccountType.PLATFORM_REVENUE,
    );

    const postings: PostingLeg[] =
      params.direction === LedgerDirection.CREDIT
        ? [
            {
              walletAccountId: revenueAccount.id,
              direction: LedgerDirection.DEBIT,
              amountKobo: params.amountKobo,
            },
            {
              walletAccountId: customerWallet.id,
              direction: LedgerDirection.CREDIT,
              amountKobo: params.amountKobo,
            },
          ]
        : [
            {
              walletAccountId: customerWallet.id,
              direction: LedgerDirection.DEBIT,
              amountKobo: params.amountKobo,
            },
            {
              walletAccountId: revenueAccount.id,
              direction: LedgerDirection.CREDIT,
              amountKobo: params.amountKobo,
            },
          ];

    const { transaction, alreadyPosted } = await postDoubleEntryTransaction(tx, {
      idempotencyKey: `ADMIN_ADJ:${params.idempotencyKey}`,
      category: 'ADJUSTMENT',
      description: `Admin adjustment (${params.direction}): ${params.reason}`,
      initiatedByUserId: params.adminUserId,
      reason: params.reason,
      isTest: true,
      postings,
    });

    if (!alreadyPosted) {
      await tx.insert(auditEvents).values({
        actorUserId: params.adminUserId,
        actorRole: AccountRole.ADMIN,
        action: 'ADMIN_LEDGER_ADJUSTMENT',
        resourceType: 'WalletAccount',
        resourceId: customerWallet.id,
        ipAddressMasked: maskIpAddress(params.ipAddress),
        metadata: {
          targetUserId: params.targetUserId,
          direction: params.direction,
          amountKobo: params.amountKobo,
          reason: params.reason,
          ledgerTransactionId: transaction.id,
        },
      });
    }

    return { transaction, alreadyPosted };
  });
}

export async function getCustomerWalletSummary(
  userId: string,
  options: { readonly limit?: number; readonly offset?: number } = {},
) {
  const limit = Math.min(Math.max(options.limit ?? 25, 1), 100);
  const offset = Math.max(options.offset ?? 0, 0);
  const db = getDb();

  const [wallet] = await db
    .select()
    .from(walletAccounts)
    .where(eq(walletAccounts.systemKey, customerWalletSystemKey(userId)))
    .limit(1);

  let ledgerDerivedBalanceKobo = 0;
  let ledgerRowCount = 0;

  if (wallet) {
    const [sumRow] = await db
      .select({
        netKobo: sql<string>`COALESCE(SUM(CASE WHEN ${ledgerEntries.direction} = 'CREDIT' THEN ${ledgerEntries.amountKobo} ELSE -${ledgerEntries.amountKobo} END), 0)`,
        entryCount: sql<string>`COUNT(*)`,
      })
      .from(ledgerEntries)
      .where(eq(ledgerEntries.walletAccountId, wallet.id));

    ledgerDerivedBalanceKobo = Number(sumRow?.netKobo ?? 0);
    ledgerRowCount = Number(sumRow?.entryCount ?? 0);
  }

  const [paymentTotals] = await db
    .select({
      pendingKobo: sql<string>`COALESCE(SUM(CASE WHEN ${payments.status} IN ('INITIALIZED', 'PENDING') THEN ${payments.amountKobo} ELSE 0 END), 0)`,
      successfulKobo: sql<string>`COALESCE(SUM(CASE WHEN ${payments.status} = 'SUCCESSFUL' THEN ${payments.amountKobo} ELSE 0 END), 0)`,
      reversedKobo: sql<string>`COALESCE(SUM(CASE WHEN ${payments.status} = 'REVERSED' THEN ${payments.amountKobo} ELSE 0 END), 0)`,
    })
    .from(payments)
    .where(eq(payments.userId, userId));

  const recentPayments = await db
    .select({
      id: payments.id,
      reference: payments.reference,
      gatewayProvider: payments.gatewayProvider,
      channel: payments.channel,
      purpose: payments.purpose,
      paymentMode: payments.paymentMode,
      currency: payments.currency,
      amountKobo: payments.amountKobo,
      feeKobo: payments.feeKobo,
      status: payments.status,
      gatewayStatus: payments.gatewayStatus,
      gatewayResponseMessage: payments.gatewayResponseMessage,
      verifiedAt: payments.verifiedAt,
      creditedAt: payments.creditedAt,
      reversedAt: payments.reversedAt,
      createdAt: payments.createdAt,
    })
    .from(payments)
    .where(eq(payments.userId, userId))
    .orderBy(desc(payments.createdAt))
    .limit(limit)
    .offset(offset);

  const recentLedger = wallet
    ? await db
        .select({
          entryId: ledgerEntries.id,
          direction: ledgerEntries.direction,
          amountKobo: ledgerEntries.amountKobo,
          balanceAfterKobo: ledgerEntries.balanceAfterKobo,
          createdAt: ledgerEntries.createdAt,
          transactionId: ledgerTransactions.id,
          transactionRef: ledgerTransactions.reference,
          category: ledgerTransactions.category,
          description: ledgerTransactions.description,
          isTest: ledgerTransactions.isTest,
          relatedPaymentId: ledgerTransactions.relatedPaymentId,
        })
        .from(ledgerEntries)
        .innerJoin(
          ledgerTransactions,
          eq(ledgerTransactions.id, ledgerEntries.ledgerTransactionId),
        )
        .where(eq(ledgerEntries.walletAccountId, wallet.id))
        .orderBy(desc(ledgerEntries.createdAt))
        .limit(limit)
        .offset(offset)
    : [];

  const cachedBalanceKobo = wallet?.cachedBalanceKobo ?? 0;

  return {
    wallet: {
      id: wallet?.id ?? null,
      currency: wallet?.currency ?? 'NGN',
      availableBalanceKobo: ledgerDerivedBalanceKobo,
      cachedBalanceKobo,
      reconciled: cachedBalanceKobo === ledgerDerivedBalanceKobo,
      isFrozen: wallet?.isFrozen ?? false,
      ledgerEntriesCount: ledgerRowCount,
    },
    totals: {
      pendingPaymentsKobo: Number(paymentTotals?.pendingKobo ?? 0),
      completedFundingKobo: Number(paymentTotals?.successfulKobo ?? 0),
      reversedFundingKobo: Number(paymentTotals?.reversedKobo ?? 0),
    },
    recentPayments,
    recentLedger,
  };
}

export async function runWalletReconciliation(triggeredByUserId: string | null) {
  const db = getDb();

  return db.transaction(async (tx) => {
    const accounts = await tx.select().from(walletAccounts);
    const ledgerSums = await tx
      .select({
        walletAccountId: ledgerEntries.walletAccountId,
        netKobo: sql<string>`COALESCE(SUM(CASE WHEN ${ledgerEntries.direction} = 'CREDIT' THEN ${ledgerEntries.amountKobo} ELSE -${ledgerEntries.amountKobo} END), 0)`,
      })
      .from(ledgerEntries)
      .groupBy(ledgerEntries.walletAccountId);

    const ledgerSumMap = new Map<string, number>(
      ledgerSums.map((row) => [row.walletAccountId, Number(row.netKobo)]),
    );

    const [paymentStats] = await tx
      .select({
        checkedCount: sql<string>`COUNT(*)`,
        uncreditedSuccessfulCount: sql<string>`COALESCE(SUM(CASE WHEN ${payments.status} = 'SUCCESSFUL' AND ${payments.creditedAt} IS NULL THEN 1 ELSE 0 END), 0)`,
      })
      .from(payments);

    const checkedPaymentsCount = Number(paymentStats?.checkedCount ?? 0);
    const uncreditedSuccessfulPaymentsCount = Number(
      paymentStats?.uncreditedSuccessfulCount ?? 0,
    );

    const discrepancies: Array<{
      walletAccountId: string;
      accountType: string;
      cachedBalanceKobo: number;
      ledgerBalanceKobo: number;
      discrepancyKobo: number;
    }> = [];

    let totalCachedKobo = 0;
    let totalLedgerKobo = 0;

    for (const acc of accounts) {
      const ledgerBalanceKobo = ledgerSumMap.get(acc.id) ?? 0;
      const discrepancyKobo = acc.cachedBalanceKobo - ledgerBalanceKobo;
      totalCachedKobo += acc.cachedBalanceKobo;
      totalLedgerKobo += ledgerBalanceKobo;

      if (discrepancyKobo !== 0) {
        discrepancies.push({
          walletAccountId: acc.id,
          accountType: acc.accountType,
          cachedBalanceKobo: acc.cachedBalanceKobo,
          ledgerBalanceKobo,
          discrepancyKobo,
        });
      }
    }

    const totalDiscrepancyKobo = totalCachedKobo - totalLedgerKobo;
    const status =
      discrepancies.length === 0 && uncreditedSuccessfulPaymentsCount === 0
        ? 'MATCHED'
        : 'DISCREPANCY';

    const runReference = generateLedgerReference('PC-REC');

    const [record] = await tx
      .insert(reconciliationRecords)
      .values({
        runReference,
        scope: 'FULL',
        walletAccountId: null,
        cachedBalanceKobo: totalCachedKobo,
        ledgerBalanceKobo: totalLedgerKobo,
        discrepancyKobo: totalDiscrepancyKobo,
        checkedPaymentsCount,
        uncreditedSuccessfulPaymentsCount,
        status,
        notes:
          status === 'MATCHED'
            ? `Checked ${accounts.length} wallet accounts and ${checkedPaymentsCount} payment records with zero discrepancy.`
            : `Detected ${discrepancies.length} wallet balance mismatches and ${uncreditedSuccessfulPaymentsCount} uncredited successful payments.`,
        triggeredByUserId,
      })
      .returning();

    await tx.insert(auditEvents).values({
      actorUserId: triggeredByUserId,
      actorRole: triggeredByUserId ? AccountRole.ADMIN : 'SYSTEM',
      action: 'RECONCILIATION_RUN',
      resourceType: 'ReconciliationRecord',
      resourceId: record.id,
      metadata: {
        runReference,
        status,
        accountsChecked: accounts.length,
        checkedPaymentsCount,
        uncreditedSuccessfulPaymentsCount,
        discrepancyKobo: totalDiscrepancyKobo,
      },
    });

    return {
      record,
      accountsChecked: accounts.length,
      discrepancies,
    };
  });
}

export async function findUncreditedSuccessfulPayments() {
  const db = getDb();
  return db
    .select({
      id: payments.id,
      reference: payments.reference,
      userId: payments.userId,
      amountKobo: payments.amountKobo,
      createdAt: payments.createdAt,
    })
    .from(payments)
    .where(and(eq(payments.status, PaymentStatus.SUCCESSFUL), isNull(payments.creditedAt)))
    .limit(50);
}
