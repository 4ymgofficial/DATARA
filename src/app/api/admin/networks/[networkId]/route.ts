import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { requireAdminApi, requirePermission } from '@/lib/security/auth-guards';
import { networkUpdateSchema } from '@/lib/validation/schemas';
import { updateAdminNetwork } from '@/services/catalogue/catalogue-service';

const networkIdSchema = z.string().uuid('Invalid network identifier');

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ networkId: string }> },
) {
  try {
    const ctx = await requireAdminApi(req.headers);
    requirePermission(ctx, 'admin:manage_pricing');

    const { networkId } = await context.params;
    const idParsed = networkIdSchema.safeParse(networkId);
    if (!idParsed.success) {
      throw new ApplicationError('VALIDATION_ERROR', 'Invalid network identifier.', 400);
    }

    const body = await req.json().catch(() => null);
    const parsed = networkUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.issues[0]?.message ?? 'Invalid network update payload.',
          },
        },
        { status: 400 },
      );
    }

    const updated = await updateAdminNetwork(
      ctx,
      idParsed.data,
      parsed.data,
      req.headers.get('x-forwarded-for'),
    );

    return NextResponse.json({ ok: true, data: { network: updated } });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
