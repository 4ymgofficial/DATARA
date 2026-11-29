import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { requireAuthenticatedApiUser } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { getDb } from '@/services/database/client';
import { auditEvents, businessMembers, users } from '@/services/database/schema';

export const dynamic = 'force-dynamic';
const schema = z.object({ email: z.email(), role: z.enum(['ADMIN', 'OPERATOR']) });
export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthenticatedApiUser(request.headers);
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) throw new ApplicationError('VALIDATION_ERROR', 'Enter an existing user email and allowed business role.', 400);
    const db = getDb();
    const [actor] = await db.select({ businessId: businessMembers.businessId, role: businessMembers.role }).from(businessMembers).where(eq(businessMembers.userId, ctx.userId)).limit(1);
    if (!actor || actor.role !== 'OWNER') throw new ApplicationError('FORBIDDEN', 'Only the business owner can invite members.', 403);
    const [target] = await db.select({ id: users.id, status: users.status }).from(users).where(eq(users.email, parsed.data.email.toLowerCase())).limit(1);
    if (!target || target.status !== 'ACTIVE') throw new ApplicationError('NOT_FOUND', 'An active DATARA account with this email was not found.', 404);
    if (target.id === ctx.userId) throw new ApplicationError('VALIDATION_ERROR', 'The owner is already a business member.', 400);
    const [member] = await db.transaction(async (tx) => {
      const inserted = await tx.insert(businessMembers).values({ businessId: actor.businessId, userId: target.id, role: parsed.data.role, invitedByUserId: ctx.userId }).onConflictDoNothing().returning();
      if (inserted[0]) await tx.insert(auditEvents).values({ actorUserId: ctx.userId, actorRole: ctx.role, action: 'BUSINESS_MEMBER_ADDED', resourceType: 'BusinessMember', resourceId: inserted[0].id, metadata: { role: parsed.data.role } });
      return inserted;
    });
    if (!member) throw new ApplicationError('CONFLICT', 'This person is already a member of the business.', 409);
    return NextResponse.json({ ok: true, data: { member: { id: member.id, role: member.role, email: target.id === ctx.userId ? ctx.email : parsed.data.email } } }, { status: 201 });
  } catch (error) { const status = error instanceof ApplicationError ? error.statusCode : 500; return NextResponse.json(toSafeErrorResponse(error), { status }); }
}
