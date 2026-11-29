import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { requireAdminApi, requirePermission } from '@/lib/security/auth-guards';
import { bundleUpdateSchema } from '@/lib/validation/schemas';
import {
  archiveBundleSafely,
  updateAdminBundle,
} from '@/services/catalogue/catalogue-service';

const bundleIdSchema = z.string().uuid('Invalid bundle identifier');

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ bundleId: string }> },
) {
  try {
    const ctx = await requireAdminApi(req.headers);
    requirePermission(ctx, 'admin:manage_pricing');

    const { bundleId } = await context.params;
    const idParsed = bundleIdSchema.safeParse(bundleId);
    if (!idParsed.success) {
      throw new ApplicationError('VALIDATION_ERROR', 'Invalid bundle identifier.', 400);
    }

    const body = await req.json().catch(() => null);
    const parsed = bundleUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.issues[0]?.message ?? 'Invalid bundle update payload.',
          },
        },
        { status: 400 },
      );
    }

    const updated = await updateAdminBundle(
      ctx,
      idParsed.data,
      parsed.data,
      req.headers.get('x-forwarded-for'),
    );

    return NextResponse.json({ ok: true, data: { bundle: updated } });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ bundleId: string }> },
) {
  try {
    const ctx = await requireAdminApi(req.headers);
    requirePermission(ctx, 'admin:manage_pricing');

    const { bundleId } = await context.params;
    const idParsed = bundleIdSchema.safeParse(bundleId);
    if (!idParsed.success) {
      throw new ApplicationError('VALIDATION_ERROR', 'Invalid bundle identifier.', 400);
    }

    const result = await archiveBundleSafely(
      ctx,
      idParsed.data,
      req.headers.get('x-forwarded-for'),
    );

    if (result.existingOrderReferences > 0) {
      return NextResponse.json({
        ok: true,
        data: {
          bundle: result.archived,
          archivedInsteadOfDeleted: true,
          existingOrderReferences: result.existingOrderReferences,
          message:
            'Bundle is referenced by existing orders and was safely archived instead of deleted.',
        },
      });
    }

    return NextResponse.json({
      ok: true,
      data: {
        bundle: result.archived,
        archivedInsteadOfDeleted: true,
        existingOrderReferences: 0,
        message: 'Bundle has been archived to preserve pricing audit history.',
      },
    });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
