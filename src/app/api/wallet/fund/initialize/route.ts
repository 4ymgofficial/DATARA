import { NextRequest, NextResponse } from 'next/server';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { requireAuthenticatedApiUser, requirePermission } from '@/lib/security/auth-guards';
import { AccountRole } from '@/types/domain';
import { checkSlidingWindowRateLimit } from '@/lib/security/rate-limit';
import { walletFundInitializeSchema } from '@/lib/validation/schemas';
import { initializeWalletFunding } from '@/services/payments/wallet-funding-service';

function resolveCallbackBaseUrl(req: NextRequest): string {
  const configured =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.BETTER_AUTH_URL?.trim() ||
    process.env.APP_URL?.trim();
  if (configured) return configured;
  return req.nextUrl.origin;
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireAuthenticatedApiUser(req.headers);
    requirePermission(ctx, 'wallet:fund_own');
    if (ctx.role === AccountRole.RESELLER && ctx.resellerApprovalStatus !== 'APPROVED') {
      throw new ApplicationError(
        'FORBIDDEN',
        'Reseller account must be approved before funding wallet.',
        403,
      );
    }

    const limit = checkSlidingWindowRateLimit(`wallet_fund_init:${ctx.userId}`, {
      maxRequests: 15,
      windowMs: 60_000,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'RATE_LIMITED',
            message: 'Too many wallet funding attempts. Please wait a moment and try again.',
          },
        },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = walletFundInitializeSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.issues[0]?.message ?? 'Invalid wallet funding request.',
          },
        },
        { status: 400 },
      );
    }

    const result = await initializeWalletFunding({
      userId: ctx.userId,
      email: ctx.email,
      amountKobo: parsed.data.amountKobo,
      channel: parsed.data.channel,
      idempotencyKey: parsed.data.idempotencyKey,
      callbackBaseUrl: resolveCallbackBaseUrl(req),
      ipAddress: req.headers.get('x-forwarded-for') ?? req.headers.get('x-real-ip'),
    });

    return NextResponse.json({
      ok: true,
      data: {
        reference: result.payment.reference,
        authorizationUrl: result.authorizationUrl,
        amountKobo: result.payment.amountKobo,
        currency: result.payment.currency,
        status: result.payment.status,
        paymentMode: result.payment.paymentMode,
        reused: result.reused,
      },
    });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
