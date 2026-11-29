import { NextRequest, NextResponse } from 'next/server';
import { asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/services/database/client';
import {
  dataBundles,
  fulfilmentAttempts,
  ledgerTransactions,
  orderEvents,
  orders,
  supplierReconciliationCases,
  supplierRoutingDecisions,
  suppliers,
  users,
} from '@/services/database/schema';
import { requireAdminApi, requirePermission } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';

export const dynamic = 'force-dynamic';

export async function GET(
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

    const db = getDb();
    const [order] = await db
      .select({
        id: orders.id,
        reference: orders.reference,
        idempotencyKey: orders.idempotencyKey,
        buyerUserId: orders.buyerUserId,
        buyerRole: orders.buyerRole,
        buyerEmail: users.email,
        buyerFullName: users.name,
        bundleName: dataBundles.name,
        bundleSku: dataBundles.sku,
        networkCode: orders.networkCode,
        recipientPhone: orders.recipientPhone,
        unitPriceKobo: orders.unitPriceKobo,
        costPriceKobo: orders.costPriceKobo,
        pricingRuleCode: orders.pricingRuleCode,
        pricingVersion: orders.pricingVersion,
        selectedSupplierId: orders.selectedSupplierId,
        supplierName: suppliers.name,
        supplierCode: suppliers.code,
        supplierReference: orders.supplierReference,
        failureReason: orders.failureReason,
        isTest: orders.isTest,
        status: orders.status,
        createdAt: orders.createdAt,
        updatedAt: orders.updatedAt,
        completedAt: orders.completedAt,
      })
      .from(orders)
      .innerJoin(users, eq(users.id, orders.buyerUserId))
      .innerJoin(dataBundles, eq(dataBundles.id, orders.dataBundleId))
      .leftJoin(suppliers, eq(suppliers.id, orders.selectedSupplierId))
      .where(eq(orders.id, orderId))
      .limit(1);

    if (!order) {
      throw new ApplicationError('NOT_FOUND', 'Order was not found.', 404);
    }

    const [events, attempts, routingDecisions, reconCases, ledgerRows] = await Promise.all([
      db
        .select()
        .from(orderEvents)
        .where(eq(orderEvents.orderId, order.id))
        .orderBy(asc(orderEvents.createdAt)),
      db
        .select({
          id: fulfilmentAttempts.id,
          attemptNumber: fulfilmentAttempts.attemptNumber,
          supplierId: fulfilmentAttempts.supplierId,
          supplierCode: suppliers.code,
          supplierName: suppliers.name,
          externalReference: fulfilmentAttempts.externalReference,
          status: fulfilmentAttempts.status,
          outcomeCategory: fulfilmentAttempts.outcomeCategory,
          responseTimeMs: fulfilmentAttempts.responseTimeMs,
          failureCode: fulfilmentAttempts.failureCode,
          failureMessage: fulfilmentAttempts.failureMessage,
          requestedAt: fulfilmentAttempts.requestedAt,
          respondedAt: fulfilmentAttempts.respondedAt,
        })
        .from(fulfilmentAttempts)
        .innerJoin(suppliers, eq(suppliers.id, fulfilmentAttempts.supplierId))
        .where(eq(fulfilmentAttempts.orderId, order.id))
        .orderBy(asc(fulfilmentAttempts.attemptNumber)),
      db
        .select()
        .from(supplierRoutingDecisions)
        .where(eq(supplierRoutingDecisions.orderId, order.id))
        .orderBy(desc(supplierRoutingDecisions.createdAt)),
      db
        .select()
        .from(supplierReconciliationCases)
        .where(eq(supplierReconciliationCases.orderId, order.id))
        .orderBy(desc(supplierReconciliationCases.createdAt)),
      db
        .select({
          id: ledgerTransactions.id,
          reference: ledgerTransactions.reference,
          category: ledgerTransactions.category,
          description: ledgerTransactions.description,
          isTest: ledgerTransactions.isTest,
          postedAt: ledgerTransactions.postedAt,
        })
        .from(ledgerTransactions)
        .where(eq(ledgerTransactions.relatedOrderId, order.id))
        .orderBy(asc(ledgerTransactions.postedAt)),
    ]);

    return NextResponse.json({
      ok: true,
      data: {
        order: {
          ...order,
          createdAt: order.createdAt.toISOString(),
          updatedAt: order.updatedAt.toISOString(),
          completedAt: order.completedAt?.toISOString() ?? null,
        },
        events: events.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })),
        attempts: attempts.map((a) => ({
          ...a,
          requestedAt: a.requestedAt.toISOString(),
          respondedAt: a.respondedAt?.toISOString() ?? null,
        })),
        routingDecisions: routingDecisions.map((r) => ({
          ...r,
          createdAt: r.createdAt.toISOString(),
        })),
        reconciliationCases: reconCases.map((c) => ({
          ...c,
          nextQueryAt: c.nextQueryAt?.toISOString() ?? null,
          lastQueriedAt: c.lastQueriedAt?.toISOString() ?? null,
          resolvedAt: c.resolvedAt?.toISOString() ?? null,
          createdAt: c.createdAt.toISOString(),
          updatedAt: c.updatedAt.toISOString(),
        })),
        ledgerTransactions: ledgerRows.map((l) => ({
          ...l,
          postedAt: l.postedAt.toISOString(),
        })),
      },
    });
  } catch (err) {
    const status = err instanceof ApplicationError ? err.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(err), { status });
  }
}
