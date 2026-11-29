/**
 * DATARA Phase 06: Idempotent Order Refund & Reversal Service
 *
 * Performs atomic PostgreSQL double-entry ledger reversals for failed orders,
 * locks the order row to prevent double-refund race conditions, updates order
 * lifecycle state, writes immutable `order_events`, logs audit records, and
 * emits an in-app notification to the buyer.
 */

import { and, eq, inArray } from 'drizzle-orm';
import { getDb } from '@/services/database/client';
import {
  auditEvents,
  ledgerTransactions,
  notifications,
  orders,
} from '@/services/database/schema';
import { ApplicationError } from '@/lib/security/errors';
import { maskIpAddress } from '@/lib/security/audit';
import { formatNairaFromKobo } from '@/lib/utils/currency';
import {
  ensureCustomerWalletAccount,
  ensureSystemWalletAccount,
  postDoubleEntryTransaction,
} from '@/services/wallet/ledger-service';
import { assertValidOrderTransition, recordOrderEvent } from '@/services/orders/order-lifecycle';
import {
  AccountRole,
  LedgerDirection,
  OrderStatus,
  WalletAccountType,
} from '@/types/domain';

export interface RefundOrderInput {
  readonly orderId: string;
  readonly reason: string;
  readonly actorUserId?: string | null;
  readonly actorRole?: AccountRole | 'SYSTEM';
  readonly ipAddress?: string | null;
}

export async function refundFailedOrder(input: RefundOrderInput) {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [lockedOrder] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, input.orderId))
      .for('update');

    if (!lockedOrder) {
      throw new ApplicationError('NOT_FOUND', 'Order was not found for refund.', 404);
    }

    const currentStatus = lockedOrder.status as OrderStatus;
    if (currentStatus === OrderStatus.REFUNDED || currentStatus === OrderStatus.REVERSED) {
      return {
        alreadyRefunded: true,
        order: lockedOrder,
        reversalTransactionId: null as string | null,
      };
    }

    const [existingReversal] = await tx
      .select()
      .from(ledgerTransactions)
      .where(
        and(
          eq(ledgerTransactions.relatedOrderId, lockedOrder.id),
          eq(ledgerTransactions.category, 'REVERSAL'),
        ),
      )
      .limit(1);

    if (existingReversal) {
      const now = new Date();
      const [syncedOrder] = await tx
        .update(orders)
        .set({
          status: OrderStatus.REFUNDED,
          failureReason: lockedOrder.failureReason ?? input.reason,
          updatedAt: now,
        })
        .where(eq(orders.id, lockedOrder.id))
        .returning();

      return {
        alreadyRefunded: true,
        order: syncedOrder,
        reversalTransactionId: existingReversal.id,
      };
    }

    assertValidOrderTransition(currentStatus, OrderStatus.REFUNDED);

    const [originalDebitTx] = await tx
      .select()
      .from(ledgerTransactions)
      .where(
        and(
          eq(ledgerTransactions.relatedOrderId, lockedOrder.id),
          inArray(ledgerTransactions.category, [
            'DATA_PURCHASE',
            'AIRTIME_PURCHASE',
            'BILL_PAYMENT',
            'DIGITAL_PURCHASE',
            'ADJUSTMENT',
          ]),
        ),
      )
      .limit(1);

    if (!originalDebitTx) {
      throw new ApplicationError(
        'CONFLICT',
        `No original wallet debit ledger transaction found for order ${lockedOrder.reference}.`,
        409,
      );
    }

    const buyerWallet = await ensureCustomerWalletAccount(tx, lockedOrder.buyerUserId);
    const revenueAccount = await ensureSystemWalletAccount(
      tx,
      WalletAccountType.PLATFORM_REVENUE,
    );

    const { transaction: reversalTx } = await postDoubleEntryTransaction(tx, {
      idempotencyKey: `REFUND:${lockedOrder.id}`,
      category: 'REVERSAL',
      description: `Automatic refund for failed order ${lockedOrder.reference}: ${input.reason}`,
      relatedOrderId: lockedOrder.id,
      reversalOfTransactionId: originalDebitTx.id,
      initiatedByUserId: input.actorUserId ?? null,
      reason: input.reason,
      isTest: lockedOrder.isTest,
      postings: [
        {
          walletAccountId: revenueAccount.id,
          direction: LedgerDirection.DEBIT,
          amountKobo: lockedOrder.unitPriceKobo,
        },
        {
          walletAccountId: buyerWallet.id,
          direction: LedgerDirection.CREDIT,
          amountKobo: lockedOrder.unitPriceKobo,
        },
      ],
    });

    const now = new Date();
    const [updatedOrder] = await tx
      .update(orders)
      .set({
        status: OrderStatus.REFUNDED,
        failureReason: input.reason,
        updatedAt: now,
      })
      .where(eq(orders.id, lockedOrder.id))
      .returning();

    await recordOrderEvent(tx, {
      orderId: lockedOrder.id,
      fromStatus: currentStatus,
      toStatus: OrderStatus.REFUNDED,
      actorUserId: input.actorUserId ?? null,
      actorRole: input.actorRole ?? 'SYSTEM',
      reason: input.reason,
      metadata: {
        reversalTransactionId: reversalTx.id,
        originalTransactionId: originalDebitTx.id,
        refundedAmountKobo: lockedOrder.unitPriceKobo,
      },
    });

    await tx.insert(auditEvents).values({
      actorUserId: input.actorUserId ?? null,
      actorRole: input.actorRole ?? 'SYSTEM',
      action: 'ORDER_REFUNDED',
      resourceType: 'Order',
      resourceId: lockedOrder.id,
      ipAddressMasked: maskIpAddress(input.ipAddress),
      metadata: {
        orderReference: lockedOrder.reference,
        previousStatus: currentStatus,
        refundedAmountKobo: lockedOrder.unitPriceKobo,
        reversalTransactionId: reversalTx.id,
        reason: input.reason,
      },
    });

    await tx.insert(notifications).values({
      userId: lockedOrder.buyerUserId,
      channel: 'IN_APP',
      title: `Wallet Refunded (${lockedOrder.reference})`,
      body: `Your order ${lockedOrder.reference} for ${lockedOrder.recipientPhone} could not be fulfilled (${input.reason}). ${formatNairaFromKobo(lockedOrder.unitPriceKobo)} has been refunded to your wallet.`,
    });

    return {
      alreadyRefunded: false,
      order: updatedOrder,
      reversalTransactionId: reversalTx.id,
    };
  });
}

export async function markOrderRefundPending(input: {
  readonly orderId: string;
  readonly reason: string;
  readonly actorUserId?: string | null;
  readonly actorRole?: AccountRole | 'SYSTEM';
}) {
  const db = getDb();
  await db.transaction(async (tx) => {
    const [locked] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, input.orderId))
      .for('update');

    if (!locked) return;
    const prev = locked.status as OrderStatus;
    if (prev === OrderStatus.REFUNDED || prev === OrderStatus.REVERSED) return;

    await tx
      .update(orders)
      .set({
        status: OrderStatus.REFUND_PENDING,
        failureReason: input.reason,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, locked.id));

    await recordOrderEvent(tx, {
      orderId: locked.id,
      fromStatus: prev,
      toStatus: OrderStatus.REFUND_PENDING,
      actorUserId: input.actorUserId ?? null,
      actorRole: input.actorRole ?? 'SYSTEM',
      reason: `Automatic refund pending retry: ${input.reason}`,
    });
  });
}
