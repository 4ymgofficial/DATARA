import { createHash, randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { requireResellerApi } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { getDb } from '@/services/database/client';
import { resellerPurchaseLinks } from '@/services/database/schema';
import { getAuthoritativeBundleQuote } from '@/services/catalogue/catalogue-service';

export const dynamic = 'force-dynamic';
const createSchema = z.object({ bundleId: z.string().uuid() });
const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
export async function GET(request: NextRequest) {
  try {
    const ctx = await requireResellerApi(request.headers);
    const links = await getDb().select({ id: resellerPurchaseLinks.id, bundleId: resellerPurchaseLinks.bundleId, expiresAt: resellerPurchaseLinks.expiresAt, revokedAt: resellerPurchaseLinks.revokedAt, createdAt: resellerPurchaseLinks.createdAt }).from(resellerPurchaseLinks).where(eq(resellerPurchaseLinks.resellerUserId, ctx.userId)).limit(100);
    return NextResponse.json({ ok: true, data: { links } });
  } catch (error) { const status = error instanceof ApplicationError ? error.statusCode : 500; return NextResponse.json(toSafeErrorResponse(error), { status }); }
}
export async function POST(request: NextRequest) {
  try {
    const ctx = await requireResellerApi(request.headers);
    const body = createSchema.safeParse(await request.json());
    if (!body.success) throw new ApplicationError('VALIDATION_ERROR', 'Select a valid product.', 400);
    const quote = await getAuthoritativeBundleQuote(body.data.bundleId, { role: ctx.role, accountStatus: ctx.status, resellerApprovalStatus: ctx.resellerApprovalStatus, resellerTier: ctx.resellerTier });
    if (!quote.quote.isPurchasablePreview) throw new ApplicationError('CONFLICT', quote.quote.unavailabilityReason ?? 'Product is not available to this reseller.', 409);
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    await getDb().insert(resellerPurchaseLinks).values({ resellerUserId: ctx.userId, bundleId: body.data.bundleId, tokenHash: tokenHash(token), expiresAt });
    return NextResponse.json({ ok: true, data: { url: `/store/checkout/${token}`, expiresAt, note: 'The URL is a product discovery link only. Customers must sign in and explicitly authorize their own purchase.' } }, { status: 201 });
  } catch (error) { const status = error instanceof ApplicationError ? error.statusCode : 500; return NextResponse.json(toSafeErrorResponse(error), { status }); }
}
export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireResellerApi(request.headers);
    const body = z.object({ id: z.string().uuid() }).safeParse(await request.json());
    if (!body.success) throw new ApplicationError('VALIDATION_ERROR', 'Invalid purchase link.', 400);
    const [link] = await getDb().update(resellerPurchaseLinks).set({ revokedAt: new Date() }).where(and(eq(resellerPurchaseLinks.id, body.data.id), eq(resellerPurchaseLinks.resellerUserId, ctx.userId), isNull(resellerPurchaseLinks.revokedAt))).returning({ id: resellerPurchaseLinks.id });
    if (!link) throw new ApplicationError('NOT_FOUND', 'Active link not found.', 404);
    return NextResponse.json({ ok: true, data: { revoked: true } });
  } catch (error) { const status = error instanceof ApplicationError ? error.statusCode : 500; return NextResponse.json(toSafeErrorResponse(error), { status }); }
}
