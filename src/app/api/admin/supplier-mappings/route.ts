import { NextRequest, NextResponse } from 'next/server';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { requireAdminApi, requirePermission } from '@/lib/security/auth-guards';
import { supplierMappingUpsertSchema } from '@/lib/validation/schemas';
import {
  listAdminSupplierMappings,
  upsertAdminSupplierMapping,
} from '@/services/catalogue/catalogue-service';

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireAdminApi(req.headers);
    requirePermission(ctx, 'admin:manage_suppliers');

    const data = await listAdminSupplierMappings();
    return NextResponse.json({ ok: true, data });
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
    const parsed = supplierMappingUpsertSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.issues[0]?.message ?? 'Invalid supplier mapping payload.',
          },
        },
        { status: 400 },
      );
    }

    const mapping = await upsertAdminSupplierMapping(
      ctx,
      parsed.data,
      req.headers.get('x-forwarded-for'),
    );

    return NextResponse.json({ ok: true, data: { mapping } });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
