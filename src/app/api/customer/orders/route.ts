import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { getDb } from '@/services/database/client';
import { orders, dataBundles } from '@/services/database/schema';
import { requireAuthenticatedApiUser, requirePermission } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { getCustomerSafeOrderStatus } from '@/services/orders/order-lifecycle';
import { AccountRole } from '@/types/domain';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireAuthenticatedApiUser(req.headers);
    requirePermission(ctx, 'orders:read_own');
    if (ctx.role === AccountRole.RESELLER && ctx.resellerApprovalStatus !== 'APPROVED') {
      throw new ApplicationError(
        'FORBIDDEN',
        'Approved reseller status is required to read order history.',
        403,
      );
    }

    const db = getDb();
    const rows = await db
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
        completedAt: orders.completedAt,
        bundleName: dataBundles.name,
        bundleAllowanceMb: dataBundles.allowanceMb,
        bundleValidity: dataBundles.validityLabel,
      })
      .from(orders)
      .innerJoin(dataBundles, eq(dataBundles.id, orders.dataBundleId))
      .where(eq(orders.buyerUserId, ctx.userId))
      .orderBy(desc(orders.createdAt))
      .limit(50);

    return NextResponse.json({
      ok: true,
      data: {
        orders: rows.map((o) => {
          const safe = getCustomerSafeOrderStatus(o.status);
          return {
            id: o.id,
            reference: o.reference,
            recipientPhone: o.recipientPhone,
            networkCode: o.networkCode,
            unitPriceKobo: o.unitPriceKobo,
            status: o.status,
            safeStatusLabel: safe.label,
            safeStatusDescription: safe.description,
            safeStatusTone: safe.tone,
            supplierReference: o.supplierReference,
            isTest: o.isTest,
            bundleName: o.bundleName,
            bundleAllowanceMb: o.bundleAllowanceMb,
            bundleValidity: o.bundleValidity,
            createdAt: o.createdAt.toISOString(),
            completedAt: o.completedAt?.toISOString() ?? null,
          };
        }),
      },
    });
  } catch (err) {
    const status = err instanceof ApplicationError ? err.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(err), { status });
  }
}
