import { NextRequest, NextResponse } from 'next/server';
import { toNextJsHandler } from 'better-auth/next-js';
import { getAuth } from '@/lib/auth/auth';
import { isDatabaseConfigured } from '@/services/database/client';
import { checkSlidingWindowRateLimit } from '@/lib/security/rate-limit';

function extractClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0]?.trim() || 'unknown';
  }
  return req.headers.get('x-real-ip') ?? 'unknown';
}

function dbUnavailableResponse() {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code: 'DATABASE_NOT_CONFIGURED',
        message: 'PostgreSQL DATABASE_URL is not configured yet.',
      },
    },
    { status: 503 },
  );
}

export async function GET(req: NextRequest) {
  if (!isDatabaseConfigured()) {
    return dbUnavailableResponse();
  }
  const { GET: authGet } = toNextJsHandler(getAuth());
  return authGet(req);
}

export async function POST(req: NextRequest) {
  if (!isDatabaseConfigured()) {
    return dbUnavailableResponse();
  }

  const clientIp = extractClientIp(req);
  const path = req.nextUrl.pathname;
  const limit = checkSlidingWindowRateLimit(`auth:${clientIp}:${path}`, {
    maxRequests: 25,
    windowMs: 60_000,
  });

  if (!limit.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many authentication requests. Please wait before trying again.',
        },
      },
      {
        status: 429,
        headers: { 'Retry-After': String(limit.retryAfterSeconds) },
      },
    );
  }

  const { POST: authPost } = toNextJsHandler(getAuth());
  return authPost(req);
}
