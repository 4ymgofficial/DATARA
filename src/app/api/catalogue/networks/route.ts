import { NextResponse } from 'next/server';
import { isDatabaseConfigured } from '@/services/database/client';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { listPublicNetworks } from '@/services/catalogue/catalogue-service';

export async function GET() {
  try {
    if (!isDatabaseConfigured()) {
      throw new ApplicationError(
        'INTERNAL_ERROR',
        'PostgreSQL database is not configured in this environment.',
        503,
      );
    }

    const networks = await listPublicNetworks();
    return NextResponse.json(
      { ok: true, data: { networks } },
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
