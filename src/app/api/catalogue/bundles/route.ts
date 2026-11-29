import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseConfigured } from '@/services/database/client';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { requireResellerApi } from '@/lib/security/auth-guards';
import { catalogueQuerySchema } from '@/lib/validation/schemas';
import {
  getApprovedResellerCatalogue,
  getPublicOrCustomerCatalogue,
} from '@/services/catalogue/catalogue-service';

export async function GET(req: NextRequest) {
  try {
    if (!isDatabaseConfigured()) {
      throw new ApplicationError(
        'INTERNAL_ERROR',
        'PostgreSQL database is not configured in this environment.',
        503,
      );
    }

    const scope = req.nextUrl.searchParams.get('scope') ?? 'retail';
    const parsed = catalogueQuerySchema.safeParse({
      page: req.nextUrl.searchParams.get('page') ?? undefined,
      pageSize: req.nextUrl.searchParams.get('pageSize') ?? undefined,
      network: req.nextUrl.searchParams.get('network') ?? undefined,
      category: req.nextUrl.searchParams.get('category') ?? undefined,
      featured: req.nextUrl.searchParams.get('featured') ?? undefined,
      q: req.nextUrl.searchParams.get('q') ?? undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.issues[0]?.message ?? 'Invalid catalogue query parameters.',
          },
        },
        { status: 400 },
      );
    }

    if (scope === 'reseller') {
      const ctx = await requireResellerApi(req.headers);
      const catalogue = await getApprovedResellerCatalogue(ctx, parsed.data);
      return NextResponse.json(
        { ok: true, data: catalogue },
        {
          headers: {
            'Cache-Control': 'private, no-store, max-age=0',
          },
        },
      );
    }

    const catalogue = await getPublicOrCustomerCatalogue(parsed.data);
    return NextResponse.json(
      { ok: true, data: catalogue },
      {
        headers: {
          'Cache-Control': 'public, max-age=30, stale-while-revalidate=60',
        },
      },
    );
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
