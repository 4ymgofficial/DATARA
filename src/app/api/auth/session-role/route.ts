import { NextRequest, NextResponse } from 'next/server';
import { getServerSessionContext } from '@/lib/security/auth-guards';
import { resolveHomeRouteForRole } from '@/lib/security/rbac';
import { toSafeErrorResponse } from '@/lib/security/errors';

export async function GET(req: NextRequest) {
  try {
    const ctx = await getServerSessionContext(req.headers);
    if (!ctx) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Authentication is required.',
          },
        },
        { status: 401 },
      );
    }

    return NextResponse.json({
      ok: true,
      data: {
        role: ctx.role,
        resellerApprovalStatus: ctx.resellerApprovalStatus,
        redirectTo: resolveHomeRouteForRole(ctx.role),
      },
    });
  } catch (error) {
    return NextResponse.json(toSafeErrorResponse(error), { status: 500 });
  }
}
