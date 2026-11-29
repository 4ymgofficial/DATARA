import { NextRequest, NextResponse } from 'next/server';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { requireAuthenticatedApiUser, requirePermission } from '@/lib/security/auth-guards';
import { AccountRole } from '@/types/domain';
import { checkSlidingWindowRateLimit } from '@/lib/security/rate-limit';
import { walletFundVerifySchema } from '@/lib/validation/schemas';
import { verifyWalletFunding } from '@/services/payments/wallet-funding-service';

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireAuthenticatedApiUser(req.headers);
    requirePermission(ctx, 'wallet:fund_own');
    if (ctx.role === AccountRole.RESELLER && ctx.resellerApprovalStatus !== 'APPROVED') {
      throw new ApplicationError(
        'FORBIDDEN',
        'Reseller account must be approved before verifying wallet deposits.',
        403,
      );
    }

    const limit = checkSlidingWindowRateLimit(`wallet_fund_verify:${ctx.userId}`, {
      maxRequests: 30,
      windowMs: 60_000,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'RATE_LIMITED',
            message: 'Too many verification checks. Please wait before retrying.',
          },
        },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = walletFundVerifySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.issues[0]?.message ?? 'Invalid payment reference.',
          },
        },
        { status: 400 },
      );
    }

    const result = await verifyWalletFunding({
      reference: parsed.data.reference,
      userId: ctx.userId,
      actorRole: ctx.role,
      ipAddress: req.headers.get('x-forwarded-for') ?? req.headers.get('x-real-ip'),
    });

    return NextResponse.json({
      ok: true,
      data: {
        reference: result.payment.reference,
        status: result.payment.status,
        amountKobo: result.payment.amountKobo,
        feeKobo: result.payment.feeKobo,
        currency: result.payment.currency,
        paymentMode: result.payment.paymentMode,
        gatewayResponseMessage: result.payment.gatewayResponseMessage,
        creditedAt: result.payment.creditedAt,
        alreadyCredited: result.alreadyCredited,
      },
    });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
