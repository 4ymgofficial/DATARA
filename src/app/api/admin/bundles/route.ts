import { NextRequest, NextResponse } from 'next/server';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { requireAdminApi, requirePermission } from '@/lib/security/auth-guards';
import { bundleCreateSchema, catalogueQuerySchema } from '@/lib/validation/schemas';
import { createAdminBundle, listAdminBundles } from '@/services/catalogue/catalogue-service';

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireAdminApi(req.headers);
    requirePermission(ctx, 'admin:manage_pricing');

    const parsed = catalogueQuerySchema.safeParse({
      page: req.nextUrl.searchParams.get('page') ?? undefined,
      pageSize: req.nextUrl.searchParams.get('pageSize') ?? undefined,
      network: req.nextUrl.searchParams.get('network') ?? undefined,
      category: req.nextUrl.searchParams.get('category') ?? undefined,
      status: req.nextUrl.searchParams.get('status') ?? undefined,
      q: req.nextUrl.searchParams.get('q') ?? undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.issues[0]?.message ?? 'Invalid bundle filter query.',
          },
        },
        { status: 400 },
      );
    }

    const result = await listAdminBundles(parsed.data);
    return NextResponse.json({ ok: true, data: result });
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
    const parsed = bundleCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.issues[0]?.message ?? 'Invalid bundle creation payload.',
          },
        },
        { status: 400 },
      );
    }

    const created = await createAdminBundle(
      ctx,
      parsed.data,
      req.headers.get('x-forwarded-for'),
    );

    return NextResponse.json({ ok: true, data: { bundle: created } }, { status: 201 });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
