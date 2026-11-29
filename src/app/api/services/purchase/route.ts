import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuthenticatedApiUser } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { executeServicePurchase } from '@/services/purchase/purchase-service';

export const dynamic = 'force-dynamic';

const purchaseSchema = z.object({
  productId: z.string().uuid(),
  rawAmountKobo: z.number().int().positive().optional().nullable(),
  recipientIdentifier: z.string().min(3).max(120),
  recipientPhone: z.string().optional().nullable(),
  serviceDetails: z.record(z.string(), z.unknown()).optional().nullable(),
  idempotencyKey: z.string().min(8).max(128).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuthenticatedApiUser(req.headers);
    const body = await req.json().catch(() => null);

    const parsed = purchaseSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApplicationError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid service purchase parameters.',
        400,
      );
    }

    const idempotencyKey =
      parsed.data.idempotencyKey ||
      req.headers.get('x-idempotency-key') ||
      `KEY-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

    const clientIp =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      null;

    const result = await executeServicePurchase({
      buyerUserId: user.userId,
      buyerRole: user.role,
      serviceProductId: parsed.data.productId,
      rawAmountKobo: parsed.data.rawAmountKobo ?? undefined,
      recipientIdentifier: parsed.data.recipientIdentifier,
      recipientPhone: parsed.data.recipientPhone ?? undefined,
      serviceDetails: parsed.data.serviceDetails ?? undefined,
      idempotencyKey,
      ipAddress: clientIp,
    });

    return NextResponse.json({
      ok: true,
      data: result,
    });
  } catch (err) {
    const status = err instanceof ApplicationError ? err.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(err), { status });
  }
}
