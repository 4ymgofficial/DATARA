import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { isDatabaseConfigured } from '@/services/database/client';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { getServerSessionContext } from '@/lib/security/auth-guards';
import { getAuthoritativeBundleQuote } from '@/services/catalogue/catalogue-service';
import { AccountRole } from '@/types/domain';

const bundleIdSchema = z.string().uuid('Invalid bundle identifier');

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ bundleId: string }> },
) {
  try {
    if (!isDatabaseConfigured()) {
      throw new ApplicationError(
        'INTERNAL_ERROR',
        'PostgreSQL database is not configured in this environment.',
        503,
      );
    }

    const { bundleId } = await context.params;
    const parsedId = bundleIdSchema.safeParse(bundleId);
    if (!parsedId.success) {
      throw new ApplicationError('VALIDATION_ERROR', 'Invalid bundle identifier.', 400);
    }

    const ctx = await getServerSessionContext(req.headers);
    const detail = await getAuthoritativeBundleQuote(
      parsedId.data,
      ctx
        ? {
            role: ctx.role,
            accountStatus: ctx.status,
            resellerApprovalStatus: ctx.resellerApprovalStatus,
            resellerTier: ctx.resellerTier,
          }
        : { role: AccountRole.CUSTOMER },
    );

    return NextResponse.json(
      { ok: true, data: { bundle: detail } },
      {
        headers: {
          'Cache-Control': ctx?.role === AccountRole.RESELLER ? 'private, no-store' : 'public, max-age=30',
        },
      },
    );
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
