import { NextRequest, NextResponse } from 'next/server';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { checkSlidingWindowRateLimit } from '@/lib/security/rate-limit';
import { processPaystackWebhook } from '@/services/payments/wallet-funding-service';

export async function POST(req: NextRequest) {
  try {
    const clientIp =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      'unknown';

    const limit = checkSlidingWindowRateLimit(`paystack_webhook:${clientIp}`, {
      maxRequests: 120,
      windowMs: 60_000,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'RATE_LIMITED',
            message: 'Webhook rate limit exceeded.',
          },
        },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
      );
    }

    const rawBody = await req.text();
    const signatureHeader = req.headers.get('x-paystack-signature');

    const outcome = await processPaystackWebhook({
      rawBody,
      signatureHeader,
      ipAddress: clientIp,
    });

    return NextResponse.json({
      ok: true,
      data: outcome,
    });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
