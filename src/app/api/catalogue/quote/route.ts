import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseConfigured } from '@/services/database/client';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { requireAuthenticatedApiUser, requirePermission } from '@/lib/security/auth-guards';
import { catalogueQuoteSchema } from '@/lib/validation/schemas';
import { getAuthoritativeBundleQuote } from '@/services/catalogue/catalogue-service';
import { PHASE_04_PREVIEW_NOTICE } from '@/config/app';

export async function POST(req: NextRequest) {
  try {
    if (!isDatabaseConfigured()) {
      throw new ApplicationError(
        'INTERNAL_ERROR',
        'PostgreSQL database is not configured in this environment.',
        503,
      );
    }

    const ctx = await requireAuthenticatedApiUser(req.headers);
    requirePermission(ctx, 'catalogue:read');

    const body = await req.json().catch(() => null);
    const parsed = catalogueQuoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.issues[0]?.message ?? 'Invalid quote request payload.',
          },
        },
        { status: 400 },
      );
    }

    const detail = await getAuthoritativeBundleQuote(parsed.data.bundleId, {
      role: ctx.role,
      accountStatus: ctx.status,
      resellerApprovalStatus: ctx.resellerApprovalStatus,
      resellerTier: ctx.resellerTier,
    });

    return NextResponse.json(
      {
        ok: true,
        data: {
          bundle: detail,
          recipientPhone: parsed.data.recipientPhone ?? null,
          previewOnly: true,
          walletDebited: false,
          orderSubmitted: false,
          notice: PHASE_04_PREVIEW_NOTICE,
        },
      },
      {
        headers: {
          'Cache-Control': 'private, no-store, max-age=0',
        },
      },
    );
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
