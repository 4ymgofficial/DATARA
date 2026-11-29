import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { getDb } from '@/services/database/client';
import { orders, dataBundles, users, suppliers } from '@/services/database/schema';
import { requireAdminApi, requirePermission } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { NetworkCode, OrderStatus } from '@/types/domain';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const adminCtx = await requireAdminApi(req.headers);
    requirePermission(adminCtx, 'orders:read_all');

    const db = getDb();
    const url = new URL(req.url);
    const statusParam = url.searchParams.get('status') ?? 'ALL';
    const q = url.searchParams.get('q')?.trim() ?? '';
    const networkParam = url.searchParams.get('network') ?? 'ALL';

    const conditions = [];
    if (statusParam !== 'ALL' && Object.values(OrderStatus).includes(statusParam as OrderStatus)) {
      conditions.push(eq(orders.status, statusParam as OrderStatus));
    }
    if (networkParam !== 'ALL' && Object.values(NetworkCode).includes(networkParam as NetworkCode)) {
      conditions.push(eq(orders.networkCode, networkParam as NetworkCode));
    }
    if (q) {
      conditions.push(
        or(
          ilike(orders.reference, `%${q}%`),
          ilike(orders.recipientPhone, `%${q}%`),
          ilike(users.email, `%${q}%`),
        ),
      );
    }

    const [summaryRow] = await db
      .select({
        totalOrders: sql<string>`COUNT(*)`,
        successfulOrders: sql<string>`COALESCE(SUM(CASE WHEN ${orders.status} IN ('SUCCESS', 'COMPLETED') THEN 1 ELSE 0 END), 0)`,
        unknownOrReviewOrders: sql<string>`COALESCE(SUM(CASE WHEN ${orders.status} IN ('UNKNOWN', 'MANUAL_REVIEW', 'PROCESSING', 'PROCESSING_FULFILMENT') THEN 1 ELSE 0 END), 0)`,
        failedOrRefundedOrders: sql<string>`COALESCE(SUM(CASE WHEN ${orders.status} IN ('FAILED', 'REFUND_PENDING', 'REFUNDED', 'REVERSED') THEN 1 ELSE 0 END), 0)`,
      })
      .from(orders);

    const rows = await db
      .select({
        id: orders.id,
        reference: orders.reference,
        recipientPhone: orders.recipientPhone,
        networkCode: orders.networkCode,
        unitPriceKobo: orders.unitPriceKobo,
        costPriceKobo: orders.costPriceKobo,
        status: orders.status,
        supplierReference: orders.supplierReference,
        failureReason: orders.failureReason,
        isTest: orders.isTest,
        createdAt: orders.createdAt,
        updatedAt: orders.updatedAt,
        completedAt: orders.completedAt,
        buyerEmail: users.email,
        buyerFullName: users.name,
        buyerRole: orders.buyerRole,
        bundleName: dataBundles.name,
        bundleSku: dataBundles.sku,
        supplierName: suppliers.name,
        supplierCode: suppliers.code,
      })
      .from(orders)
      .innerJoin(users, eq(users.id, orders.buyerUserId))
      .innerJoin(dataBundles, eq(dataBundles.id, orders.dataBundleId))
      .leftJoin(suppliers, eq(suppliers.id, orders.selectedSupplierId))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(orders.createdAt))
      .limit(100);

    return NextResponse.json({
      ok: true,
      data: {
        summary: {
          totalOrders: Number(summaryRow?.totalOrders ?? 0),
          successfulOrders: Number(summaryRow?.successfulOrders ?? 0),
          unknownOrReviewOrders: Number(summaryRow?.unknownOrReviewOrders ?? 0),
          failedOrRefundedOrders: Number(summaryRow?.failedOrRefundedOrders ?? 0),
        },
        orders: rows.map((o) => ({
          ...o,
          createdAt: o.createdAt.toISOString(),
          updatedAt: o.updatedAt.toISOString(),
          completedAt: o.completedAt?.toISOString() ?? null,
        })),
      },
    });
  } catch (err) {
    const status = err instanceof ApplicationError ? err.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(err), { status });
  }
}
