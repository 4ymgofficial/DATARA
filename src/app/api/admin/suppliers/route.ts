import { NextRequest, NextResponse } from 'next/server';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { requireAdminApi, requirePermission } from '@/lib/security/auth-guards';
import { listAllSuppliersWithHealth, upsertSupplierConfig, runSupplierHealthCheck } from '@/services/fulfilment/registry';
import { syncSupplierCatalogue } from '@/services/fulfilment/mapping';
import { getDb } from '@/services/database/client';
import { supplierReconciliationCases, suppliers, dataBundles } from '@/services/database/schema';
import { asc, desc, eq } from 'drizzle-orm';
import { NetworkCode } from '@/types/domain';

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireAdminApi(req.headers);
    requirePermission(ctx, 'admin:manage_suppliers');

    const supplierList = await listAllSuppliersWithHealth();
    const db = getDb();

    const reconciliationRows = await db
      .select({
        id: supplierReconciliationCases.id,
        supplierId: supplierReconciliationCases.supplierId,
        supplierCode: suppliers.code,
        internalReference: supplierReconciliationCases.internalReference,
        supplierReference: supplierReconciliationCases.supplierReference,
        outcome: supplierReconciliationCases.outcome,
        reconciliationStatus: supplierReconciliationCases.reconciliationStatus,
        queryAttempts: supplierReconciliationCases.queryAttempts,
        maxQueryAttempts: supplierReconciliationCases.maxQueryAttempts,
        lastProviderMessage: supplierReconciliationCases.lastProviderMessage,
        resolutionNote: supplierReconciliationCases.resolutionNote,
        createdAt: supplierReconciliationCases.createdAt,
      })
      .from(supplierReconciliationCases)
      .leftJoin(suppliers, eq(suppliers.id, supplierReconciliationCases.supplierId))
      .orderBy(desc(supplierReconciliationCases.createdAt))
      .limit(50);

    return NextResponse.json({
      ok: true,
      data: {
        suppliers: supplierList,
        reconciliationCases: reconciliationRows.map((r) => ({
          ...r,
          createdAt: r.createdAt.toISOString(),
        })),
      },
    });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireAdminApi(req.headers);
    requirePermission(ctx, 'admin:manage_suppliers');

    const body = await req.json().catch(() => null);
    if (!body) {
      throw new ApplicationError('VALIDATION_ERROR', 'Request body is required.', 400);
    }

    const action = body.action;
    if (action === 'UPDATE_CONFIG') {
      const result = await upsertSupplierConfig(
        ctx,
        {
          supplierId: body.supplierId,
          isActive: Boolean(body.isActive),
          isSuspended: Boolean(body.isSuspended),
          suspensionReason: body.suspensionReason ?? null,
          priorityOrder: Number(body.priorityOrder ?? 1),
          timeoutMs: Number(body.timeoutMs ?? 15000),
          rateLimitPerMinute: Number(body.rateLimitPerMinute ?? 60),
          apiBaseUrl: body.apiBaseUrl ?? null,
          supportedNetworks: (body.supportedNetworks ?? ['MTN', 'AIRTEL', 'GLO', '9MOBILE']) as NetworkCode[],
          apiKeyCredential: body.apiKeyCredential ?? null,
        },
        req.headers.get('x-forwarded-for'),
      );
      return NextResponse.json({ ok: true, data: result });
    }

    if (action === 'HEALTH_CHECK') {
      const health = await runSupplierHealthCheck(body.supplierId);
      return NextResponse.json({ ok: true, data: health });
    }

    if (action === 'SYNC_CATALOGUE') {
      const syncResult = await syncSupplierCatalogue(ctx, body.supplierId, req.headers.get('x-forwarded-for'));
      return NextResponse.json({ ok: true, data: syncResult });
    }

    throw new ApplicationError('VALIDATION_ERROR', 'Invalid supplier management action.', 400);
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
