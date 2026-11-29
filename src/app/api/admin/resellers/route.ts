import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { getDb } from '@/services/database/client';
import { resellerProfiles, users } from '@/services/database/schema';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { requireAdminApi, requirePermission } from '@/lib/security/auth-guards';

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireAdminApi(req.headers);
    requirePermission(ctx, 'admin:manage_resellers');

    const db = getDb();
    const rows = await db
      .select({
        resellerProfileId: resellerProfiles.id,
        userId: resellerProfiles.userId,
        businessName: resellerProfiles.businessName,
        contactName: resellerProfiles.contactName,
        tierCode: resellerProfiles.tierCode,
        approvalStatus: resellerProfiles.approvalStatus,
        email: users.email,
        createdAt: resellerProfiles.createdAt,
      })
      .from(resellerProfiles)
      .innerJoin(users, eq(users.id, resellerProfiles.userId))
      .orderBy(desc(resellerProfiles.createdAt))
      .limit(100);

    return NextResponse.json({ ok: true, data: rows });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
