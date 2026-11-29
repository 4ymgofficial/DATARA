import { NextRequest, NextResponse } from 'next/server';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { requirePermission, requireResellerApi } from '@/lib/security/auth-guards';

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireResellerApi(req.headers);
    requirePermission(ctx, 'reseller:manage_customers');

    return NextResponse.json({
      ok: true,
      data: {
        resellerUserId: ctx.userId,
        approvalStatus: ctx.resellerApprovalStatus,
        customers: [],
        note: 'Approved reseller session verified. Downstream buyer persistence activates in Phase 05.',
      },
    });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
