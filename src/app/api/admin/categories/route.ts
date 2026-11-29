import { NextRequest, NextResponse } from 'next/server';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { requireAdminApi, requirePermission } from '@/lib/security/auth-guards';
import { bundleCategoryCreateSchema } from '@/lib/validation/schemas';
import { createAdminCategory, listAllCategories } from '@/services/catalogue/catalogue-service';

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireAdminApi(req.headers);
    requirePermission(ctx, 'admin:manage_pricing');

    const categories = await listAllCategories();
    return NextResponse.json({ ok: true, data: { categories } });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireAdminApi(req.headers);
    requirePermission(ctx, 'admin:manage_pricing');

    const body = await req.json().catch(() => null);
    const parsed = bundleCategoryCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.issues[0]?.message ?? 'Invalid category payload.',
          },
        },
        { status: 400 },
      );
    }

    const created = await createAdminCategory(
      ctx,
      parsed.data,
      req.headers.get('x-forwarded-for'),
    );

    return NextResponse.json({ ok: true, data: { category: created } }, { status: 201 });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
