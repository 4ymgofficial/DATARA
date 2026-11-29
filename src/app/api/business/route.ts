import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { requireAuthenticatedApiUser } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { getDb } from '@/services/database/client';
import { auditEvents, businessAccounts, businessBeneficiaries, businessMembers, businessPurchaseBatches } from '@/services/database/schema';

export const dynamic = 'force-dynamic';
const createSchema = z.object({ businessName: z.string().trim().min(2).max(160), contactEmail: z.email(), contactPhone: z.string().trim().min(10).max(20) });
const beneficiarySchema = z.object({ displayName: z.string().trim().min(1).max(120), phone: z.string().trim().min(10).max(20) });

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthenticatedApiUser(request.headers);
    const memberships = await getDb().select({ business: businessAccounts, role: businessMembers.role }).from(businessMembers).innerJoin(businessAccounts, eq(businessMembers.businessId, businessAccounts.id)).where(eq(businessMembers.userId, ctx.userId)).limit(10);
    const business = memberships[0];
    if (!business) return NextResponse.json({ ok: true, data: { business: null, role: null, beneficiaries: [] } });
    const [beneficiaries, batches] = await Promise.all([
      getDb().select({ id: businessBeneficiaries.id, displayName: businessBeneficiaries.displayName, phone: businessBeneficiaries.phone, isActive: businessBeneficiaries.isActive }).from(businessBeneficiaries).where(and(eq(businessBeneficiaries.businessId, business.business.id), eq(businessBeneficiaries.isActive, true))).limit(250),
      getDb().select({ id: businessPurchaseBatches.id, status: businessPurchaseBatches.status, totalCount: businessPurchaseBatches.totalCount, succeededCount: businessPurchaseBatches.succeededCount, failedCount: businessPurchaseBatches.failedCount, totalCostKobo: businessPurchaseBatches.totalCostKobo, createdAt: businessPurchaseBatches.createdAt }).from(businessPurchaseBatches).where(eq(businessPurchaseBatches.businessId, business.business.id)).orderBy(businessPurchaseBatches.createdAt).limit(50),
    ]);
    return NextResponse.json({ ok: true, data: { business: business.business, role: business.role, beneficiaries, batches } });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthenticatedApiUser(request.headers);
    const parsed = createSchema.safeParse(await request.json());
    if (!parsed.success) throw new ApplicationError('VALIDATION_ERROR', 'Enter a valid business name and contact details.', 400);
    const db = getDb();
    const [existing] = await db.select({ id: businessAccounts.id }).from(businessAccounts).where(eq(businessAccounts.ownerUserId, ctx.userId)).limit(1);
    if (existing) throw new ApplicationError('CONFLICT', 'A business account already exists for this owner.', 409);
    const created = await db.transaction(async (tx) => {
      const [account] = await tx.insert(businessAccounts).values({ ownerUserId: ctx.userId, ...parsed.data }).returning();
      await tx.insert(businessMembers).values({ businessId: account.id, userId: ctx.userId, role: 'OWNER', invitedByUserId: ctx.userId });
      await tx.insert(auditEvents).values({ actorUserId: ctx.userId, actorRole: ctx.role, action: 'BUSINESS_ACCOUNT_CREATED', resourceType: 'BusinessAccount', resourceId: account.id, metadata: { businessName: account.businessName } });
      return account;
    });
    return NextResponse.json({ ok: true, data: { business: created, role: 'OWNER', beneficiaries: [] } }, { status: 201 });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireAuthenticatedApiUser(request.headers);
    const parsed = beneficiarySchema.safeParse(await request.json());
    if (!parsed.success) throw new ApplicationError('VALIDATION_ERROR', 'Enter a valid beneficiary name and Nigerian phone number.', 400);
    const [membership] = await getDb().select({ businessId: businessMembers.businessId, role: businessMembers.role }).from(businessMembers).where(eq(businessMembers.userId, ctx.userId)).limit(1);
    if (!membership || !['OWNER', 'ADMIN'].includes(membership.role)) throw new ApplicationError('FORBIDDEN', 'Business owner or admin privileges are required to manage beneficiaries.', 403);
    const [beneficiary] = await getDb().insert(businessBeneficiaries).values({ ...parsed.data, businessId: membership.businessId, createdByUserId: ctx.userId }).onConflictDoNothing().returning({ id: businessBeneficiaries.id, displayName: businessBeneficiaries.displayName, phone: businessBeneficiaries.phone });
    if (!beneficiary) throw new ApplicationError('CONFLICT', 'This phone number is already on the business beneficiary list.', 409);
    return NextResponse.json({ ok: true, data: { beneficiary } }, { status: 201 });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
