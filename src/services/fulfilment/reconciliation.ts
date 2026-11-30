/**
 * Unknown Transaction Protection & Reconciliation Engine (Phase 05 -> Phase 06)
 *
 * Guarantees that if a provider timeout or ambiguous response occurs during
 * fulfilment dispatch:
 * 1. Transaction outcome is marked UNKNOWN.
 * 2. Original supplier reference is preserved.
 * 3. Prevents duplicate automatic purchases to secondary suppliers.
 * 4. Queues asynchronous status checks against the actual original supplier.
 * 5. On confirmed failure, executes idempotent double-entry wallet refund.
 * 6. Escalates unresolved cases to administrator review & notifies buyer.
 */

import { eq, and, lte } from 'drizzle-orm';
import { getDb } from '@/services/database/client';
import {
  supplierReconciliationCases,
  fulfilmentAttempts,
  orders,
  suppliers,
  notifications,
} from '@/services/database/schema';
import { getSupplierAdapter, getSupplierCredentials } from './registry';
import { recordAuditEvent } from '@/lib/security/audit';
import type { AuthenticatedContext } from '@/lib/security/auth-guards';
import { ApplicationError } from '@/lib/security/errors';
import { recordOrderEvent } from '@/services/orders/order-lifecycle';
import { markOrderRefundPending, refundFailedOrder } from '@/services/orders/refund-service';
import { AccountRole, FulfilmentStatus, OrderStatus } from '@/types/domain';

export async function createUnknownTransactionCase(input: {
  fulfilmentAttemptId: string;
  orderId: string;
  supplierId: string;
  internalReference: string;
  supplierReference?: string | null;
  idempotencyKey: string;
  providerMessage: string;
}): Promise<string> {
  const db = getDb();

  const [saved] = await db
    .insert(supplierReconciliationCases)
    .values({
      fulfilmentAttemptId: input.fulfilmentAttemptId,
      orderId: input.orderId,
      supplierId: input.supplierId,
      internalReference: input.internalReference,
      supplierReference: input.supplierReference ?? null,
      idempotencyKey: input.idempotencyKey,
      outcome: 'UNKNOWN',
      reconciliationStatus: 'PENDING_QUERY',
      queryAttempts: 1,
      maxQueryAttempts: 5,
      nextQueryAt: new Date(Date.now() + 60_000),
      lastQueriedAt: new Date(),
      lastProviderMessage: input.providerMessage,
    })
    .onConflictDoNothing()
    .returning({ id: supplierReconciliationCases.id });

  return saved?.id ?? 'existing-case';
}

export async function reconcileSingleCaseById(
  caseId: string,
  actorCtx?: { userId: string | null; role: AccountRole | 'SYSTEM' },
): Promise<{
  status: string;
  message: string;
}> {
  const db = getDb();
  const [c] = await db
    .select()
    .from(supplierReconciliationCases)
    .where(eq(supplierReconciliationCases.id, caseId))
    .limit(1);

  if (!c) {
    throw new ApplicationError('NOT_FOUND', 'Reconciliation case not found.', 404);
  }

  const [supplierRow] = await db
    .select()
    .from(suppliers)
    .where(eq(suppliers.id, c.supplierId))
    .limit(1);

  const [attempt] = c.fulfilmentAttemptId
    ? await db
        .select()
        .from(fulfilmentAttempts)
        .where(eq(fulfilmentAttempts.id, c.fulfilmentAttemptId))
        .limit(1)
    : [];

  const supplierRef = c.supplierReference ?? attempt?.externalReference ?? null;
  if (!supplierRow || !supplierRef) {
    await db.transaction(async (tx) => {
      await tx
        .update(supplierReconciliationCases)
        .set({
          reconciliationStatus: 'ESCALATED_ADMIN',
          resolutionNote: 'Escalated to admin review: missing supplier record or provider reference for status query.',
          updatedAt: new Date(),
        })
        .where(eq(supplierReconciliationCases.id, c.id));

      if (c.orderId) {
        const [ord] = await tx.select().from(orders).where(eq(orders.id, c.orderId)).limit(1);
        if (ord) {
          await tx
            .update(orders)
            .set({ status: OrderStatus.MANUAL_REVIEW, updatedAt: new Date() })
            .where(eq(orders.id, ord.id));

          await recordOrderEvent(tx, {
            orderId: ord.id,
            fromStatus: ord.status as OrderStatus,
            toStatus: OrderStatus.MANUAL_REVIEW,
            actorUserId: actorCtx?.userId ?? null,
            actorRole: actorCtx?.role ?? 'SYSTEM',
            reason: 'Escalated to manual review due to missing supplier reference during reconciliation.',
          });
        }
      }
    });

    return {
      status: 'ESCALATED_ADMIN',
      message: 'Missing supplier reference; escalated to manual review.',
    };
  }

  const creds = await getSupplierCredentials(supplierRow.id);
  const adapter = getSupplierAdapter(
    supplierRow.adapterKey === 'TEMPLATE' ? 'TEMPLATE' : supplierRow.adapterKey || supplierRow.code,
    creds,
  );
  const statusResult = await adapter.queryTransactionStatus(supplierRef);

  const nextAttempts = c.queryAttempts + 1;
  const now = new Date();

  if (statusResult.status === FulfilmentStatus.SUCCEEDED) {
    await db.transaction(async (tx) => {
      await tx
        .update(supplierReconciliationCases)
        .set({
          outcome: 'SUCCESS',
          reconciliationStatus: 'RESOLVED_SUCCESS',
          queryAttempts: nextAttempts,
          lastQueriedAt: now,
          lastProviderMessage: statusResult.providerMessage,
          resolvedAt: now,
          resolutionNote: 'Reconciled successfully via upstream status query.',
          updatedAt: now,
        })
        .where(eq(supplierReconciliationCases.id, c.id));

      if (attempt) {
        await tx
          .update(fulfilmentAttempts)
          .set({
            status: FulfilmentStatus.SUCCEEDED,
            outcomeCategory: 'SUCCESS',
            respondedAt: now,
          })
          .where(eq(fulfilmentAttempts.id, attempt.id));
      }

      if (c.orderId) {
        const [ord] = await tx.select().from(orders).where(eq(orders.id, c.orderId)).limit(1);
        if (ord && ord.status !== OrderStatus.SUCCESS && ord.status !== OrderStatus.COMPLETED) {
          await tx
            .update(orders)
            .set({
              status: OrderStatus.SUCCESS,
              supplierReference: supplierRef,
              completedAt: now,
              updatedAt: now,
            })
            .where(eq(orders.id, ord.id));

          await recordOrderEvent(tx, {
            orderId: ord.id,
            fromStatus: ord.status as OrderStatus,
            toStatus: OrderStatus.SUCCESS,
            actorUserId: actorCtx?.userId ?? null,
            actorRole: actorCtx?.role ?? 'SYSTEM',
            reason: `Confirmed delivered during supplier reconciliation (${supplierRow.code}).`,
            metadata: { supplierReference: supplierRef },
          });

          await tx.insert(notifications).values({
            userId: ord.buyerUserId,
            channel: 'IN_APP',
            title: `Order Confirmed (${ord.reference})`,
            body: `Good news: your ${ord.networkCode} data order ${ord.reference} to ${ord.recipientPhone} has been confirmed successful after supplier verification.`,
          });
        }
      }
    });

    return { status: 'RESOLVED_SUCCESS', message: statusResult.providerMessage };
  }

  if (statusResult.status === FulfilmentStatus.FAILED) {
    await db.transaction(async (tx) => {
      await tx
        .update(supplierReconciliationCases)
        .set({
          outcome: 'FAILED',
          reconciliationStatus: 'RESOLVED_FAILED',
          queryAttempts: nextAttempts,
          lastQueriedAt: now,
          lastProviderMessage: statusResult.providerMessage,
          resolvedAt: now,
          resolutionNote: 'Reconciled as failed by upstream provider. Automatic refund triggered.',
          updatedAt: now,
        })
        .where(eq(supplierReconciliationCases.id, c.id));

      if (attempt) {
        await tx
          .update(fulfilmentAttempts)
          .set({
            status: FulfilmentStatus.FAILED,
            outcomeCategory: 'FAILED',
            failureMessage: statusResult.providerMessage,
            respondedAt: now,
          })
          .where(eq(fulfilmentAttempts.id, attempt.id));
      }
    });

    if (c.orderId) {
      try {
        await refundFailedOrder({
          orderId: c.orderId,
          reason: `Supplier ${supplierRow.code} confirmed failure during reconciliation: ${statusResult.providerMessage}`,
          actorUserId: actorCtx?.userId ?? null,
          actorRole: actorCtx?.role ?? 'SYSTEM',
        });
      } catch {
        await markOrderRefundPending({
          orderId: c.orderId,
          reason: statusResult.providerMessage,
          actorUserId: actorCtx?.userId ?? null,
          actorRole: actorCtx?.role ?? 'SYSTEM',
        });
      }
    }

    return { status: 'RESOLVED_FAILED', message: statusResult.providerMessage };
  }

  if (nextAttempts >= c.maxQueryAttempts) {
    await db.transaction(async (tx) => {
      await tx
        .update(supplierReconciliationCases)
        .set({
          reconciliationStatus: 'ESCALATED_ADMIN',
          queryAttempts: nextAttempts,
          lastQueriedAt: now,
          lastProviderMessage: statusResult.providerMessage,
          resolutionNote: 'Max query attempts reached without definitive confirmation. Escalated for manual admin review.',
          updatedAt: now,
        })
        .where(eq(supplierReconciliationCases.id, c.id));

      if (c.orderId) {
        const [ord] = await tx.select().from(orders).where(eq(orders.id, c.orderId)).limit(1);
        if (ord && ord.status === OrderStatus.UNKNOWN) {
          await tx
            .update(orders)
            .set({ status: OrderStatus.MANUAL_REVIEW, updatedAt: now })
            .where(eq(orders.id, ord.id));

          await recordOrderEvent(tx, {
            orderId: ord.id,
            fromStatus: OrderStatus.UNKNOWN,
            toStatus: OrderStatus.MANUAL_REVIEW,
            actorUserId: actorCtx?.userId ?? null,
            actorRole: actorCtx?.role ?? 'SYSTEM',
            reason: 'Automatic supplier status checks exhausted; escalated to manual admin review.',
          });
        }
      }
    });

    return {
      status: 'ESCALATED_ADMIN',
      message: 'Max query attempts reached; escalated to manual admin review.',
    };
  }

  const delayMs = Math.pow(2, nextAttempts) * 60_000;
  await db
    .update(supplierReconciliationCases)
    .set({
      queryAttempts: nextAttempts,
      lastQueriedAt: now,
      nextQueryAt: new Date(Date.now() + delayMs),
      lastProviderMessage: statusResult.providerMessage,
      updatedAt: now,
    })
    .where(eq(supplierReconciliationCases.id, c.id));

  return {
    status: 'PENDING_QUERY',
    message: statusResult.providerMessage,
  };
}

export async function processReconciliationQueue(): Promise<number> {
  const db = getDb();
  const now = new Date();

  const pendingCases = await db
    .select()
    .from(supplierReconciliationCases)
    .where(
      and(
        eq(supplierReconciliationCases.reconciliationStatus, 'PENDING_QUERY'),
        lte(supplierReconciliationCases.nextQueryAt, now),
      ),
    )
    .limit(20);

  let processedCount = 0;

  for (const c of pendingCases) {
    try {
      await reconcileSingleCaseById(c.id, { userId: null, role: 'SYSTEM' });
      processedCount += 1;
    } catch {
      // transient failure — will retry on next run
    }
  }

  return processedCount;
}

export async function adminResolveReconciliationCase(
  adminCtx: AuthenticatedContext,
  caseId: string,
  resolutionAction: 'FORCE_SUCCESS' | 'FORCE_FAILED' | 'ESCALATE',
  resolutionNote: string,
  ipAddress?: string | null,
) {
  const db = getDb();
  const [c] = await db
    .select()
    .from(supplierReconciliationCases)
    .where(eq(supplierReconciliationCases.id, caseId))
    .limit(1);

  if (!c) {
    throw new ApplicationError('NOT_FOUND', 'Reconciliation case not found.', 404);
  }

  const nextStatus =
    resolutionAction === 'ESCALATE'
      ? 'ESCALATED_ADMIN'
      : resolutionAction === 'FORCE_SUCCESS'
      ? 'RESOLVED_SUCCESS'
      : 'RESOLVED_FAILED';
  const outcome = resolutionAction === 'FORCE_SUCCESS' ? 'SUCCESS' : 'FAILED';
  const now = new Date();

  const updated = await db.transaction(async (tx) => {
    const [res] = await tx
      .update(supplierReconciliationCases)
      .set({
        reconciliationStatus: nextStatus,
        outcome: resolutionAction === 'ESCALATE' ? c.outcome : outcome,
        resolvedByUserId: adminCtx.userId,
        resolutionNote,
        resolvedAt: resolutionAction === 'ESCALATE' ? null : now,
        updatedAt: now,
      })
      .where(eq(supplierReconciliationCases.id, caseId))
      .returning();

    if (c.orderId && resolutionAction === 'FORCE_SUCCESS') {
      const [ord] = await tx.select().from(orders).where(eq(orders.id, c.orderId)).limit(1);
      if (ord) {
        await tx
          .update(orders)
          .set({
            status: OrderStatus.SUCCESS,
            completedAt: now,
            updatedAt: now,
          })
          .where(eq(orders.id, ord.id));

        await recordOrderEvent(tx, {
          orderId: ord.id,
          fromStatus: ord.status as OrderStatus,
          toStatus: OrderStatus.SUCCESS,
          actorUserId: adminCtx.userId,
          actorRole: AccountRole.ADMIN,
          reason: `Admin resolved reconciliation case as SUCCESS: ${resolutionNote}`,
        });
      }
    } else if (c.orderId && resolutionAction === 'ESCALATE') {
      const [ord] = await tx.select().from(orders).where(eq(orders.id, c.orderId)).limit(1);
      if (ord) {
        await tx
          .update(orders)
          .set({ status: OrderStatus.MANUAL_REVIEW, updatedAt: now })
          .where(eq(orders.id, ord.id));

        await recordOrderEvent(tx, {
          orderId: ord.id,
          fromStatus: ord.status as OrderStatus,
          toStatus: OrderStatus.MANUAL_REVIEW,
          actorUserId: adminCtx.userId,
          actorRole: AccountRole.ADMIN,
          reason: `Admin escalated reconciliation case: ${resolutionNote}`,
        });
      }
    }

    return res;
  });

  if (c.orderId && resolutionAction === 'FORCE_FAILED') {
    await refundFailedOrder({
      orderId: c.orderId,
      reason: `Admin resolved reconciliation case as FAILED: ${resolutionNote}`,
      actorUserId: adminCtx.userId,
      actorRole: AccountRole.ADMIN,
      ipAddress,
    });
  }

  await recordAuditEvent({
    actorUserId: adminCtx.userId,
    actorRole: adminCtx.role,
    action: `RECONCILIATION_CASE_${resolutionAction}`,
    resourceType: 'SupplierReconciliationCase',
    resourceId: caseId,
    ipAddress,
    metadata: { resolutionAction, resolutionStatus: updated.reconciliationStatus, resolutionNote },
  });

  return updated;
}
