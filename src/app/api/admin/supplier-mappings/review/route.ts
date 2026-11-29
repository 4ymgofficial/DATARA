import { NextRequest, NextResponse } from 'next/server';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { requireAdminApi, requirePermission } from '@/lib/security/auth-guards';
import { reviewSupplierMapping } from '@/services/fulfilment/mapping';

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireAdminApi(req.headers);
    requirePermission(ctx, 'admin:manage_suppliers');

    const body = await req.json().catch(() => null);
    if (!body?.mappingId || !body?.action) {
      throw new ApplicationError('VALIDATION_ERROR', 'mappingId and action are required.', 400);
    }

    const updated = await reviewSupplierMapping(
      ctx,
      body.mappingId,
      body.action,
      body.rejectedReason,
      req.headers.get('x-forwarded-for'),
    );

    return NextResponse.json({ ok: true, data: { mapping: updated } });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
