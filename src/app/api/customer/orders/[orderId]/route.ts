import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/services/database/client';
import { dataBundles, orderEvents, orders } from '@/services/database/schema';
import { requireAuthenticatedApiUser, requirePermission } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { getCustomerSafeOrderStatus } from '@/services/orders/order-lifecycle';
import { AccountRole } from '@/types/domain';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ orderId: string }> },
) {
  try {
    const ctx = await requireAuthenticatedApiUser(req.headers);
    requirePermission(ctx, 'orders:read_own');
    if (ctx.role === AccountRole.RESELLER && ctx.resellerApprovalStatus !== 'APPROVED') {
      throw new ApplicationError(
        'FORBIDDEN',
        'Approved reseller status is required to read order details.',
        403,
      );
    }

    const { orderId } = await params;
    if (!z.string().uuid().safeParse(orderId).success) {
      throw new ApplicationError('VALIDATION_ERROR', 'Invalid order ID.', 400);
    }

    const db = getDb();
    const [orderRow] = await db
      .select({
        id: orders.id,
        reference: orders.reference,
        recipientPhone: orders.recipientPhone,
        networkCode: orders.networkCode,
        unitPriceKobo: orders.unitPriceKobo,
        status: orders.status,
        supplierReference: orders.supplierReference,
        isTest: orders.isTest,
        createdAt: orders.createdAt,
        updatedAt: orders.updatedAt,
        completedAt: orders.completedAt,
        bundleName: dataBundles.name,
        bundleAllowanceMb: dataBundles.allowanceMb,
        bundleValidity: dataBundles.validityLabel,
      })
      .from(orders)
      .innerJoin(dataBundles, eq(dataBundles.id, orders.dataBundleId))
      .where(and(eq(orders.id, orderId), eq(orders.buyerUserId, ctx.userId)))
      .limit(1);

    if (!orderRow) {
      throw new ApplicationError('NOT_FOUND', 'Order was not found.', 404);
    }

    const events = await db
      .select({
        id: orderEvents.id,
        toStatus: orderEvents.toStatus,
        createdAt: orderEvents.createdAt,
      })
      .from(orderEvents)
      .where(eq(orderEvents.orderId, orderRow.id))
      .orderBy(asc(orderEvents.createdAt));

    const safe = getCustomerSafeOrderStatus(orderRow.status);

    return NextResponse.json({
      ok: true,
      data: {
        order: {
          ...orderRow,
          safeStatusLabel: safe.label,
          safeStatusDescription: safe.description,
          safeStatusTone: safe.tone,
          createdAt: orderRow.createdAt.toISOString(),
          updatedAt: orderRow.updatedAt.toISOString(),
          completedAt: orderRow.completedAt?.toISOString() ?? null,
        },
        timeline: events.map((ev) => {
          const evSafe = getCustomerSafeOrderStatus(ev.toStatus);
          return {
            id: ev.id,
            statusLabel: evSafe.label,
            description: evSafe.description,
            tone: evSafe.tone,
            createdAt: ev.createdAt.toISOString(),
          };
        }),
      },
    });
  } catch (err) {
    const status = err instanceof ApplicationError ? err.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(err), { status });
  }
}
