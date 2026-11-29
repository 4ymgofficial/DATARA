import { NextRequest, NextResponse } from 'next/server';
import { desc } from 'drizzle-orm';
import { z } from 'zod';
import { requireAdminApi, requirePermission } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { getDb } from '@/services/database/client';
import { auditEvents, referralCampaigns } from '@/services/database/schema';

export const dynamic = 'force-dynamic';
const schema = z.object({ name: z.string().trim().min(2).max(120), status: z.enum(['DRAFT', 'ACTIVE', 'PAUSED']), rewardType: z.literal('WALLET_CREDIT'), rewardAmountKobo: z.number().int().positive().max(1_000_000), qualifyingSpendKobo: z.number().int().nonnegative().max(1_000_000_000), startsAt: z.iso.datetime().optional(), endsAt: z.iso.datetime().optional() }).refine((value) => !value.startsAt || !value.endsAt || new Date(value.endsAt) > new Date(value.startsAt), { message: 'End date must be after start date.' });
export async function GET(request: NextRequest) {
  try { const ctx = await requireAdminApi(request.headers); requirePermission(ctx, 'admin:manage_pricing'); const campaigns = await getDb().select().from(referralCampaigns).orderBy(desc(referralCampaigns.createdAt)).limit(100); return NextResponse.json({ ok: true, data: { campaigns } }); }
  catch (error) { const status = error instanceof ApplicationError ? error.statusCode : 500; return NextResponse.json(toSafeErrorResponse(error), { status }); }
}
export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAdminApi(request.headers); requirePermission(ctx, 'admin:manage_pricing');
    const parsed = schema.safeParse(await request.json()); if (!parsed.success) throw new ApplicationError('VALIDATION_ERROR', 'Campaign details are invalid.', 400);
    const [campaign] = await getDb().transaction(async (tx) => {
      const created = await tx.insert(referralCampaigns).values({ ...parsed.data, startsAt: parsed.data.startsAt ? new Date(parsed.data.startsAt) : null, endsAt: parsed.data.endsAt ? new Date(parsed.data.endsAt) : null, createdByUserId: ctx.userId }).returning();
      await tx.insert(auditEvents).values({ actorUserId: ctx.userId, actorRole: ctx.role, action: 'REFERRAL_CAMPAIGN_CREATED', resourceType: 'ReferralCampaign', resourceId: created[0].id, metadata: { status: created[0].status, rewardAmountKobo: created[0].rewardAmountKobo } });
      return created;
    });
    return NextResponse.json({ ok: true, data: { campaign } }, { status: 201 });
  } catch (error) { const status = error instanceof ApplicationError ? error.statusCode : 500; return NextResponse.json(toSafeErrorResponse(error), { status }); }
}
