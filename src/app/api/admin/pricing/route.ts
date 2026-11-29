import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { requireAdminApi, requirePermission } from '@/lib/security/auth-guards';
import {
  bundlePricingUpdateSchema,
  pricingRuleUpsertSchema,
} from '@/lib/validation/schemas';
import {
  getAdminPricingAndHistory,
  updateAdminBundlePricing,
  upsertAdminPricingRule,
} from '@/services/catalogue/catalogue-service';

const pricingActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('UPDATE_BUNDLE_PRICING'),
    payload: bundlePricingUpdateSchema,
  }),
  z.object({
    action: z.literal('UPSERT_PRICING_RULE'),
    payload: pricingRuleUpsertSchema,
  }),
]);

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireAdminApi(req.headers);
    requirePermission(ctx, 'admin:manage_pricing');

    const bundleId = req.nextUrl.searchParams.get('bundleId') ?? undefined;
    if (bundleId && !z.string().uuid().safeParse(bundleId).success) {
      throw new ApplicationError('VALIDATION_ERROR', 'Invalid bundleId filter.', 400);
    }

    const limitParam = Number(req.nextUrl.searchParams.get('limit') ?? 40);
    const result = await getAdminPricingAndHistory({
      bundleId,
      limit: Number.isFinite(limitParam) ? limitParam : 40,
    });

    return NextResponse.json({ ok: true, data: result });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireAdminApi(req.headers);
    requirePermission(ctx, 'admin:manage_pricing');

    const body = await req.json().catch(() => null);
    const parsed = pricingActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.issues[0]?.message ?? 'Invalid pricing management payload.',
          },
        },
        { status: 400 },
      );
    }

    const ip = req.headers.get('x-forwarded-for');

    if (parsed.data.action === 'UPDATE_BUNDLE_PRICING') {
      const config = await updateAdminBundlePricing(ctx, parsed.data.payload, ip);
      return NextResponse.json({ ok: true, data: { pricingConfig: config } });
    }

    const rule = await upsertAdminPricingRule(ctx, parsed.data.payload, ip);
    return NextResponse.json({ ok: true, data: { pricingRule: rule } });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
