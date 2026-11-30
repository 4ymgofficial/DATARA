import { NextRequest, NextResponse } from 'next/server';
import { toNextJsHandler } from 'better-auth/next-js';
import {
  AuthConfigurationError,
  getAuth,
  isAuthSecretConfigured,
} from '@/lib/auth/auth';
import { isDatabaseConfigured } from '@/services/database/client';
import { checkSlidingWindowRateLimit } from '@/lib/security/rate-limit';

function extractClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0]?.trim() || 'unknown';
  }
  return req.headers.get('x-real-ip') ?? 'unknown';
}

function authUnavailableResponse(
  code: 'DATABASE_NOT_CONFIGURED' | 'AUTH_SECRET_NOT_CONFIGURED',
  message: string,
) {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code,
        message,
      },
    },
    { status: 503 },
  );
}

function preflightAuthConfigError(): NextResponse | null {
  if (!isDatabaseConfigured()) {
    return authUnavailableResponse(
      'DATABASE_NOT_CONFIGURED',
      'PostgreSQL DATABASE_URL is not configured yet.',
    );
  }
  if (process.env.NODE_ENV === 'production' && !isAuthSecretConfigured()) {
    return authUnavailableResponse(
      'AUTH_SECRET_NOT_CONFIGURED',
      'Server authentication secret (BETTER_AUTH_SECRET >= 32 characters) is not configured in the production environment.',
    );
  }
  return null;
}

export async function GET(req: NextRequest) {
  const configError = preflightAuthConfigError();
  if (configError) {
    return configError;
  }

  try {
    const { GET: authGet } = toNextJsHandler(getAuth());
    return await authGet(req);
  } catch (error) {
    if (error instanceof AuthConfigurationError) {
      return authUnavailableResponse(error.code, error.message);
    }
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'AUTH_SERVICE_ERROR',
          message: 'Authentication service is temporarily unavailable.',
        },
      },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  const configError = preflightAuthConfigError();
  if (configError) {
    return configError;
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

  try {
    const { POST: authPost } = toNextJsHandler(getAuth());
    return await authPost(req);
  } catch (error) {
    if (error instanceof AuthConfigurationError) {
      return authUnavailableResponse(error.code, error.message);
    }
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'AUTH_SERVICE_ERROR',
          message: 'Authentication service is temporarily unavailable.',
        },
      },
      { status: 500 },
    );
  }
}
