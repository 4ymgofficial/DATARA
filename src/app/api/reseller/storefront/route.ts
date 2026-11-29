import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { requireResellerApi } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { getDb } from '@/services/database/client';
import { resellerStorefronts } from '@/services/database/schema';

export const dynamic = 'force-dynamic';
const schema = z.object({
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9](?:[a-z0-9-]{1,44}[a-z0-9])?$/).max(48),
  storeName: z.string().trim().min(2).max(120),
  description: z.string().trim().max(280).default(''),
  contactEmail: z.email().optional().or(z.literal('')),
  contactPhone: z.string().trim().max(20).optional().or(z.literal('')),
  theme: z.enum(['DATARA', 'OCEAN', 'FOREST']).default('DATARA'),
  isPublished: z.boolean().default(false),
});

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireResellerApi(request.headers);
    const [store] = await getDb().select().from(resellerStorefronts).where(eq(resellerStorefronts.resellerUserId, ctx.userId)).limit(1);
    return NextResponse.json({ ok: true, data: { store: store ?? null } });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const ctx = await requireResellerApi(request.headers);
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) throw new ApplicationError('VALIDATION_ERROR', 'Check the storefront details and try again.', 400);
    const db = getDb();
    const [existingSlug] = await db.select({ id: resellerStorefronts.id, resellerUserId: resellerStorefronts.resellerUserId }).from(resellerStorefronts).where(eq(resellerStorefronts.slug, parsed.data.slug)).limit(1);
    if (existingSlug && existingSlug.resellerUserId !== ctx.userId) throw new ApplicationError('CONFLICT', 'That storefront address is already in use.', 409);
    const [store] = await db.insert(resellerStorefronts).values({ ...parsed.data, resellerUserId: ctx.userId, updatedAt: new Date() }).onConflictDoUpdate({ target: resellerStorefronts.resellerUserId, set: { ...parsed.data, updatedAt: new Date() } }).returning();
    return NextResponse.json({ ok: true, data: { store } });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
