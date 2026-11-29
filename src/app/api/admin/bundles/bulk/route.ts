import { NextRequest, NextResponse } from 'next/server';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { requireAdminApi, requirePermission } from '@/lib/security/auth-guards';
import { bundleBulkActionSchema } from '@/lib/validation/schemas';
import { bulkUpdateAdminBundles } from '@/services/catalogue/catalogue-service';

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireAdminApi(req.headers);
    requirePermission(ctx, 'admin:manage_pricing');

    const body = await req.json().catch(() => null);
    const parsed = bundleBulkActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.issues[0]?.message ?? 'Invalid bulk action payload.',
          },
        },
        { status: 400 },
      );
    }

    const updated = await bulkUpdateAdminBundles(
      ctx,
      { bundleIds: parsed.data.bundleIds, action: parsed.data.action },
      req.headers.get('x-forwarded-for'),
    );

    return NextResponse.json({
      ok: true,
      data: {
        action: parsed.data.action,
        affectedCount: updated.length,
        updated,
      },
    });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
