import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { and, eq, gte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { requireAuthenticatedApiUser } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { getDb } from '@/services/database/client';
import { businessAccounts, businessMembers, businessPurchaseBatches, businessPurchaseBatchItems, businessBeneficiaries } from '@/services/database/schema';
import { getAuthoritativeBundleQuote } from '@/services/catalogue/catalogue-service';
import { executeDataPurchase } from '@/services/purchase/purchase-service';
import { AccountRole } from '@/types/domain';

export const dynamic = 'force-dynamic';
const requestSchema = z.object({ mode: z.enum(['preview', 'confirm']), bundleId: z.string().uuid(), phones: z.array(z.string().trim().min(10).max(20)).min(1).max(50), idempotencyKey: z.string().min(16).max(128).optional() });
const normalizePhone = (phone: string) => {
  const cleaned = phone.replace(/[\s()-]/g, '');
  if (/^0(?:70|80|81|90|91)\d{8}$/.test(cleaned)) return `+234${cleaned.slice(1)}`;
  if (/^\+?234(?:70|80|81|90|91)\d{8}$/.test(cleaned)) return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
  throw new ApplicationError('VALIDATION_ERROR', `Invalid Nigerian recipient number: ${phone}`, 400);
};

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthenticatedApiUser(request.headers);
    const parsed = requestSchema.safeParse(await request.json());
    if (!parsed.success) throw new ApplicationError('VALIDATION_ERROR', 'Choose a product and provide 1–50 unique recipients.', 400);
    const phones = parsed.data.phones.map(normalizePhone);
    if (new Set(phones).size !== phones.length) throw new ApplicationError('VALIDATION_ERROR', 'Duplicate recipient phone numbers were found.', 400);
    const db = getDb();
    const [membership] = await db.select({ businessId: businessMembers.businessId, role: businessMembers.role }).from(businessMembers).where(eq(businessMembers.userId, ctx.userId)).limit(1);
    if (!membership || !['OWNER', 'ADMIN', 'OPERATOR'].includes(membership.role)) throw new ApplicationError('FORBIDDEN', 'An authorized business member is required.', 403);
    const [account] = await db.select().from(businessAccounts).where(and(eq(businessAccounts.id, membership.businessId), eq(businessAccounts.status, 'ACTIVE'))).limit(1);
    if (!account) throw new ApplicationError('FORBIDDEN', 'The business account is not active.', 403);
    const activeBeneficiaries = await db.select({ phone: businessBeneficiaries.phone }).from(businessBeneficiaries).where(and(eq(businessBeneficiaries.businessId, membership.businessId), eq(businessBeneficiaries.isActive, true)));
    const allowedPhones = new Set(activeBeneficiaries.map((item) => normalizePhone(item.phone)));
    const unlisted = phones.find((phone) => !allowedPhones.has(phone));
    if (unlisted) throw new ApplicationError('VALIDATION_ERROR', `Recipient ${unlisted} is not an approved business beneficiary.`, 400);
    const quote = await getAuthoritativeBundleQuote(parsed.data.bundleId, { role: ctx.role, accountStatus: ctx.status, resellerApprovalStatus: ctx.resellerApprovalStatus, resellerTier: ctx.resellerTier });
    if (!quote.quote.isPurchasablePreview) throw new ApplicationError('CONFLICT', quote.quote.unavailabilityReason ?? 'Product is unavailable.', 409);
    const estimatedTotalKobo = quote.quote.finalPriceKobo * phones.length;
    if (!Number.isSafeInteger(estimatedTotalKobo)) throw new ApplicationError('VALIDATION_ERROR', 'Bulk total exceeds the supported amount.', 400);
    if (parsed.data.mode === 'preview') return NextResponse.json({ ok: true, data: { recipientCount: phones.length, estimatedUnitPriceKobo: quote.quote.finalPriceKobo, estimatedTotalKobo, recipients: phones, note: 'Estimate only. Final product prices are recalculated by the purchase engine during confirmation.' } });
    if (!parsed.data.idempotencyKey) throw new ApplicationError('VALIDATION_ERROR', 'A confirmation idempotency key is required.', 400);
    if (!account.dailyLimitKobo || !account.transactionLimitKobo) throw new ApplicationError('CONFLICT', 'Business spending limits must be configured by an administrator before bulk purchases can be confirmed.', 409);
    if (estimatedTotalKobo > account.transactionLimitKobo) throw new ApplicationError('CONFLICT', 'This batch is above the configured per-transaction limit.', 409);
    if (account.approvalLimitKobo > 0 && estimatedTotalKobo > account.approvalLimitKobo && !['OWNER', 'ADMIN'].includes(membership.role)) throw new ApplicationError('FORBIDDEN', 'This batch exceeds the approval threshold and requires an owner or business admin.', 403);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const created = await db.transaction(async (tx) => {
      const [lockedAccount] = await tx.select({ id: businessAccounts.id, dailyLimitKobo: businessAccounts.dailyLimitKobo }).from(businessAccounts).where(eq(businessAccounts.id, account.id)).for('update');
      const [existing] = await tx.select().from(businessPurchaseBatches).where(and(eq(businessPurchaseBatches.businessId, account.id), eq(businessPurchaseBatches.idempotencyKey, parsed.data.idempotencyKey!))).limit(1);
      if (existing) return { batch: existing, repeated: true };
      const [spent] = await tx.select({ amount: sql<number>`COALESCE(SUM(${businessPurchaseBatches.totalCostKobo}), 0)` }).from(businessPurchaseBatches).where(and(eq(businessPurchaseBatches.businessId, account.id), gte(businessPurchaseBatches.createdAt, today)));
      if (!lockedAccount || Number(spent?.amount ?? 0) + estimatedTotalKobo > lockedAccount.dailyLimitKobo) throw new ApplicationError('CONFLICT', 'The daily business spending limit would be exceeded.', 409);
      const [batch] = await tx.insert(businessPurchaseBatches).values({ businessId: account.id, createdByUserId: ctx.userId, bundleId: parsed.data.bundleId, idempotencyKey: parsed.data.idempotencyKey!, totalCount: phones.length, totalCostKobo: estimatedTotalKobo }).returning();
      await tx.insert(businessPurchaseBatchItems).values(phones.map((phone) => ({ batchId: batch.id, recipientPhone: phone, status: 'PENDING' })));
      await tx.execute(sql`INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, metadata) VALUES (${ctx.userId}, ${ctx.role}, 'BUSINESS_BULK_PURCHASE_AUTHORIZED', 'BusinessPurchaseBatch', ${batch.id}, ${JSON.stringify({ totalCount: phones.length, estimatedTotalKobo })}::jsonb)`);
      return { batch, repeated: false };
    });
    if (created.repeated) return NextResponse.json({ ok: true, data: { batchId: created.batch.id, status: created.batch.status, idempotentReplay: true } });

    let succeededCount = 0; let failedCount = 0; let actualTotalKobo = 0;
    const items = await db.select().from(businessPurchaseBatchItems).where(eq(businessPurchaseBatchItems.batchId, created.batch.id));
    for (const item of items) {
      try {
        const result = await executeDataPurchase({ buyerUserId: ctx.userId, buyerRole: ctx.role as AccountRole, bundleId: parsed.data.bundleId, recipientPhone: item.recipientPhone, idempotencyKey: `BULK:${created.batch.id}:${item.id}` });
        const orderId = result.order.id;
        if (['SUCCESS', 'COMPLETED'].includes(result.order.status)) {
          succeededCount += 1; actualTotalKobo += result.order.unitPriceKobo;
          await db.update(businessPurchaseBatchItems).set({ status: 'SUCCEEDED', orderId }).where(eq(businessPurchaseBatchItems.id, item.id));
        } else if (['FAILED', 'REFUNDED'].includes(result.order.status)) {
          failedCount += 1;
          await db.update(businessPurchaseBatchItems).set({ status: 'FAILED', orderId, failureMessage: 'The individual order did not complete successfully.' }).where(eq(businessPurchaseBatchItems.id, item.id));
        } else {
          actualTotalKobo += result.order.unitPriceKobo;
          await db.update(businessPurchaseBatchItems).set({ status: 'UNKNOWN', orderId, failureMessage: 'This order is awaiting reconciliation. It will not be submitted again.' }).where(eq(businessPurchaseBatchItems.id, item.id));
        }
      } catch (error) {
        failedCount += 1;
        const safeMessage = error instanceof ApplicationError ? error.message.slice(0, 240) : 'Order could not be submitted. Contact support before retrying.';
        await db.update(businessPurchaseBatchItems).set({ status: 'FAILED', failureCode: error instanceof ApplicationError ? error.code.slice(0, 40) : 'PURCHASE_ERROR', failureMessage: safeMessage }).where(eq(businessPurchaseBatchItems.id, item.id));
      }
    }
    const status = failedCount === 0 && succeededCount === items.length ? 'SUCCEEDED' : succeededCount === 0 && failedCount === items.length ? 'FAILED' : 'PARTIAL';
    await db.update(businessPurchaseBatches).set({ status, succeededCount, failedCount, totalCostKobo: actualTotalKobo, completedAt: new Date() }).where(eq(businessPurchaseBatches.id, created.batch.id));
    return NextResponse.json({ ok: true, data: { batchId: created.batch.id, status, totalCount: items.length, succeededCount, failedCount, unknownCount: items.length - succeededCount - failedCount, totalCostKobo: actualTotalKobo, note: 'Each recipient was processed independently through the existing wallet and purchase engine. Unknown orders are not retried.' } }, { status: 201 });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
