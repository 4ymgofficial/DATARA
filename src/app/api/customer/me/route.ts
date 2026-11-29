import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/services/database/client';
import { customerProfiles, users } from '@/services/database/schema';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { assertResourceOwnerOrAdmin, requireCustomerApi, requirePermission } from '@/lib/security/auth-guards';

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireCustomerApi(req.headers);
    requirePermission(ctx, 'orders:read_own');

    // Prevent IDOR: reject any attempt to query a different userId via query param
    const requestedUserId = req.nextUrl.searchParams.get('userId');
    if (requestedUserId) {
      assertResourceOwnerOrAdmin(ctx, requestedUserId);
    }

    const db = getDb();
    const [profile] = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
        status: users.status,
        emailVerified: users.emailVerified,
        firstName: customerProfiles.firstName,
        lastName: customerProfiles.lastName,
        kycTier: customerProfiles.kycTier,
      })
      .from(users)
      .leftJoin(customerProfiles, eq(customerProfiles.userId, users.id))
      .where(eq(users.id, ctx.userId))
      .limit(1);

    if (!profile) {
      throw new ApplicationError('NOT_FOUND', 'Customer profile not found.', 404);
    }

    return NextResponse.json({ ok: true, data: profile });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
