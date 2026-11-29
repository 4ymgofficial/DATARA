import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/services/database/client';
import {
  auditEvents,
  notifications,
  orders,
  supplierReconciliationCases,
} from '@/services/database/schema';
import { requireAdminApi, requirePermission } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { maskIpAddress } from '@/lib/security/audit';
import { adminOrderActionSchema } from '@/lib/validation/schemas';
import { assertValidOrderTransition, recordOrderEvent } from '@/services/orders/order-lifecycle';
import { refundFailedOrder } from '@/services/orders/refund-service';
import { reconcileSingleCaseById } from '@/services/fulfilment/reconciliation';
import { AccountRole, OrderStatus } from '@/types/domain';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ orderId: string }> },
) {
  try {
    const adminCtx = await requireAdminApi(req.headers);
    requirePermission(adminCtx, 'orders:read_all');

    const { orderId } = await params;
    if (!z.string().uuid().safeParse(orderId).success) {
      throw new ApplicationError('VALIDATION_ERROR', 'Invalid order ID.', 400);
    }

    const body = await req.json().catch(() => null);
    const parsed = adminOrderActionSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApplicationError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid administrative order action payload.',
        400,
      );
    }

    const { action, reason } = parsed.data;
    const ip = req.headers.get('x-forwarded-for') ?? req.headers.get('x-real-ip') ?? null;
    const db = getDb();

    const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!order) {
      throw new ApplicationError('NOT_FOUND', 'Order was not found.', 404);
    }

    if (action === 'REFUND' || action === 'RETRY_REFUND') {
      const refunded = await refundFailedOrder({
        orderId: order.id,
        reason,
        actorUserId: adminCtx.userId,
        actorRole: AccountRole.ADMIN,
        ipAddress: ip,
      });

      return NextResponse.json({
        ok: true,
        data: {
          order: refunded.order,
          alreadyRefunded: refunded.alreadyRefunded,
          reversalTransactionId: refunded.reversalTransactionId,
        },
      });
    }

    if (action === 'QUERY_SUPPLIER') {
      const [reconCase] = await db
        .select()
        .from(supplierReconciliationCases)
        .where(eq(supplierReconciliationCases.orderId, order.id))
        .orderBy(desc(supplierReconciliationCases.createdAt))
        .limit(1);

      if (!reconCase) {
        throw new ApplicationError(
          'CONFLICT',
          'No supplier reconciliation case exists for this order.',
          409,
        );
      }

      const reconResult = await reconcileSingleCaseById(reconCase.id, {
        userId: adminCtx.userId,
        role: AccountRole.ADMIN,
      });

      await db.insert(auditEvents).values({
        actorUserId: adminCtx.userId,
        actorRole: AccountRole.ADMIN,
        action: 'ADMIN_ORDER_QUERY_SUPPLIER',
        resourceType: 'Order',
        resourceId: order.id,
        ipAddressMasked: maskIpAddress(ip),
        metadata: {
          orderReference: order.reference,
          reconciliationCaseId: reconCase.id,
          reconciliationStatus: reconResult.status,
          reason,
        },
      });

      const [refreshed] = await db.select().from(orders).where(eq(orders.id, order.id)).limit(1);
      return NextResponse.json({
        ok: true,
        data: { order: refreshed, reconciliation: reconResult },
      });
    }

    const currentStatus = order.status as OrderStatus;
    const targetStatus =
      action === 'MARK_SUCCESS' ? OrderStatus.SUCCESS : OrderStatus.MANUAL_REVIEW;
    assertValidOrderTransition(currentStatus, targetStatus);

    const now = new Date();
    const updated = await db.transaction(async (tx) => {
      const [upd] = await tx
        .update(orders)
        .set({
          status: targetStatus,
          completedAt: targetStatus === OrderStatus.SUCCESS ? now : order.completedAt,
          updatedAt: now,
        })
        .where(eq(orders.id, order.id))
        .returning();

      await recordOrderEvent(tx, {
        orderId: order.id,
        fromStatus: currentStatus,
        toStatus: targetStatus,
        actorUserId: adminCtx.userId,
        actorRole: AccountRole.ADMIN,
        reason,
        metadata: { action },
      });

      if (targetStatus === OrderStatus.SUCCESS) {
        await tx
          .update(supplierReconciliationCases)
          .set({
            reconciliationStatus: 'RESOLVED_SUCCESS',
            outcome: 'SUCCESS',
            resolvedByUserId: adminCtx.userId,
            resolutionNote: reason,
            resolvedAt: now,
            updatedAt: now,
          })
          .where(eq(supplierReconciliationCases.orderId, order.id));

        await tx.insert(notifications).values({
          userId: order.buyerUserId,
          channel: 'IN_APP',
          title: `Order Verified Successful (${order.reference})`,
          body: `Your ${order.networkCode} data order ${order.reference} to ${order.recipientPhone} has been confirmed successful after administrative verification.`,
        });
      }

      await tx.insert(auditEvents).values({
        actorUserId: adminCtx.userId,
        actorRole: AccountRole.ADMIN,
        action: `ADMIN_ORDER_${action}`,
        resourceType: 'Order',
        resourceId: order.id,
        ipAddressMasked: maskIpAddress(ip),
        metadata: {
          orderReference: order.reference,
          previousStatus: currentStatus,
          newStatus: targetStatus,
          reason,
        },
      });

      return upd;
    });

    return NextResponse.json({ ok: true, data: { order: updated } });
  } catch (err) {
    const status = err instanceof ApplicationError ? err.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(err), { status });
  }
}
