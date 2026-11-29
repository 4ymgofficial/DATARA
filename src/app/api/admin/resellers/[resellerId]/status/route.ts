import { NextRequest, NextResponse } from 'next/server';
import { and, eq, isNull } from 'drizzle-orm';
import { getDb } from '@/services/database/client';
import { auditEvents, resellerProfiles, roleAssignments, users } from '@/services/database/schema';
import { resellerApprovalSchema } from '@/lib/validation/schemas';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { requireAdminApi, requirePermission } from '@/lib/security/auth-guards';
import { maskIpAddress } from '@/lib/security/audit';
import { AccountRole } from '@/types/domain';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ resellerId: string }> },
) {
  try {
    const ctx = await requireAdminApi(req.headers);
    requirePermission(ctx, 'admin:manage_resellers');

    const { resellerId } = await context.params;
    const rawBody = await req.json();
    const parsed = resellerApprovalSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.issues[0]?.message ?? 'Invalid approval payload.',
          },
        },
        { status: 400 },
      );
    }

    const db = getDb();
    const updated = await db.transaction(async (tx) => {
      const [profile] = await tx
        .select()
        .from(resellerProfiles)
        .where(eq(resellerProfiles.id, resellerId))
        .limit(1);

      if (!profile) {
        throw new ApplicationError('NOT_FOUND', 'Reseller profile not found.', 404);
      }

      const [nextProfile] = await tx
        .update(resellerProfiles)
        .set({
          approvalStatus: parsed.data.approvalStatus,
          tierCode: parsed.data.tierCode ?? profile.tierCode,
          approvedByUserId: ctx.userId,
          approvedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(resellerProfiles.id, resellerId))
        .returning();

      if (parsed.data.approvalStatus === 'APPROVED') {
        await tx
          .update(users)
          .set({ role: AccountRole.RESELLER, updatedAt: new Date() })
          .where(eq(users.id, profile.userId));

        await tx
          .update(roleAssignments)
          .set({ revokedAt: new Date() })
          .where(and(eq(roleAssignments.userId, profile.userId), isNull(roleAssignments.revokedAt)));

        await tx.insert(roleAssignments).values({
          userId: profile.userId,
          role: AccountRole.RESELLER,
          assignedByUserId: ctx.userId,
        });
      }

      await tx.insert(auditEvents).values({
        actorUserId: ctx.userId,
        actorRole: AccountRole.ADMIN,
        action:
          parsed.data.approvalStatus === 'APPROVED'
            ? 'RESELLER_APPROVED'
            : 'RESELLER_SUSPENDED',
        resourceType: 'ResellerProfile',
        resourceId: resellerId,
        ipAddressMasked: maskIpAddress(req.headers.get('x-forwarded-for')),
        metadata: {
          targetUserId: profile.userId,
          approvalStatus: parsed.data.approvalStatus,
          tierCode: parsed.data.tierCode ?? profile.tierCode,
        },
      });

      return nextProfile;
    });

    return NextResponse.json({ ok: true, data: updated });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
