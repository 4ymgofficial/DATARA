import { createHash, randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, gte, isNull, lte, or } from 'drizzle-orm';
import { requireAuthenticatedApiUser } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { getDb } from '@/services/database/client';
import { referralCampaigns, referralCodes, referrals, referralRewards } from '@/services/database/schema';

export const dynamic = 'force-dynamic';
function makeCode() { return randomBytes(6).toString('base64url').replace(/[-_]/g, '').slice(0, 10).toUpperCase(); }
export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthenticatedApiUser(request.headers);
    const db = getDb();
    let [code] = await db.select().from(referralCodes).where(eq(referralCodes.userId, ctx.userId)).limit(1);
    if (!code) {
      for (let attempt = 0; attempt < 3 && !code; attempt += 1) {
        const [created] = await db.insert(referralCodes).values({ userId: ctx.userId, code: makeCode() }).onConflictDoNothing().returning();
        code = created ?? (await db.select().from(referralCodes).where(eq(referralCodes.userId, ctx.userId)).limit(1))[0];
      }
    }
    if (!code) throw new ApplicationError('INTERNAL_ERROR', 'Referral code is temporarily unavailable.', 503);
    const referred = await db.select({ id: referrals.id, status: referrals.status, createdAt: referrals.createdAt, qualifiedAt: referrals.qualifiedAt }).from(referrals).where(eq(referrals.referrerUserId, ctx.userId)).orderBy(desc(referrals.createdAt)).limit(100);
    const rewards = await db.select({ id: referralRewards.id, amountKobo: referralRewards.amountKobo, status: referralRewards.status, createdAt: referralRewards.createdAt }).from(referralRewards).where(eq(referralRewards.recipientUserId, ctx.userId)).orderBy(desc(referralRewards.createdAt)).limit(100);
    const earnedKobo = rewards.filter((reward) => reward.status === 'CREDITED').reduce((total, reward) => total + reward.amountKobo, 0);
    return NextResponse.json({ ok: true, data: { code: code.code, sharePath: `/register?ref=${encodeURIComponent(code.code)}`, referrals: referred, rewards, earnedKobo, eligible: referred.filter((item) => item.status === 'QUALIFIED').length } });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthenticatedApiUser(request.headers);
    const body = await request.json() as { code?: unknown };
    if (typeof body.code !== 'string' || !/^[A-Z0-9]{6,20}$/i.test(body.code)) throw new ApplicationError('VALIDATION_ERROR', 'Invalid referral code.', 400);
    const db = getDb();
    const [code] = await db.select().from(referralCodes).where(eq(referralCodes.code, body.code.toUpperCase())).limit(1);
    if (!code) throw new ApplicationError('NOT_FOUND', 'Referral code not found.', 404);
    if (code.userId === ctx.userId) throw new ApplicationError('VALIDATION_ERROR', 'Self-referrals are not eligible.', 400);
    const [existing] = await db.select({ id: referrals.id }).from(referrals).where(eq(referrals.referredUserId, ctx.userId)).limit(1);
    if (existing) return NextResponse.json({ ok: true, data: { recorded: false, reason: 'Referral already recorded.' } });
    const now = new Date();
    const [campaign] = await db.select({ id: referralCampaigns.id }).from(referralCampaigns).where(and(eq(referralCampaigns.status, 'ACTIVE'), or(isNull(referralCampaigns.startsAt), lte(referralCampaigns.startsAt, now)), or(isNull(referralCampaigns.endsAt), gte(referralCampaigns.endsAt, now)))).limit(1);
    await db.insert(referrals).values({ referralCodeId: code.id, referrerUserId: code.userId, referredUserId: ctx.userId, campaignId: campaign?.id ?? null }).onConflictDoNothing();
    const auditHash = createHash('sha256').update(`${code.id}:${ctx.userId}`).digest('hex').slice(0, 16);
    return NextResponse.json({ ok: true, data: { recorded: true, reference: auditHash } }, { status: 201 });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
