import { NextRequest, NextResponse } from 'next/server';
import { executeDataPurchase } from '@/services/purchase/purchase-service';
import { requirePermission, requireResellerApi } from '@/lib/security/auth-guards';
import { checkSlidingWindowRateLimit } from '@/lib/security/rate-limit';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { purchaseRequestSchema } from '@/lib/validation/schemas';
import { AccountRole } from '@/types/domain';

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireResellerApi(req.headers);
    requirePermission(ctx, 'orders:create_wholesale');

    const limit = checkSlidingWindowRateLimit(`reseller_purchase:${ctx.userId}`, {
      maxRequests: 20,
      windowMs: 60_000,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'RATE_LIMITED',
            message: 'Too many wholesale purchase attempts. Please wait a moment and try again.',
          },
        },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = purchaseRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApplicationError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid wholesale purchase payload.',
        400,
      );
    }

    const ip = req.headers.get('x-forwarded-for') ?? req.headers.get('x-real-ip') ?? null;
    const result = await executeDataPurchase({
      buyerUserId: ctx.userId,
      buyerRole: AccountRole.RESELLER,
      bundleId: parsed.data.bundleId,
      recipientPhone: parsed.data.recipientPhone,
      idempotencyKey: parsed.data.idempotencyKey,
      ipAddress: ip,
    });

    return NextResponse.json({ ok: true, data: result });
  } catch (err) {
    const status = err instanceof ApplicationError ? err.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(err), { status });
  }
}
