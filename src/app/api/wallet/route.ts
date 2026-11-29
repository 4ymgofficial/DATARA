import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseConfigured } from '@/services/database/client';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import {
  assertResourceOwnerOrAdmin,
  requireAuthenticatedApiUser,
  requirePermission,
} from '@/lib/security/auth-guards';
import { AccountRole } from '@/types/domain';
import {
  MAX_WALLET_FUNDING_KOBO,
  MIN_WALLET_FUNDING_KOBO,
} from '@/lib/validation/schemas';
import { getCustomerWalletSummary } from '@/services/wallet/ledger-service';
import { getPaystackRuntimeConfig } from '@/services/payments/paystack-validator';

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireAuthenticatedApiUser(req.headers);
    requirePermission(ctx, 'wallet:read_own');
    if (ctx.role === AccountRole.RESELLER && ctx.resellerApprovalStatus !== 'APPROVED') {
      throw new ApplicationError(
        'FORBIDDEN',
        'Reseller account must be approved before accessing wallet services.',
        403,
      );
    }

    const requestedUserId = req.nextUrl.searchParams.get('userId');
    if (requestedUserId) {
      assertResourceOwnerOrAdmin(ctx, requestedUserId);
    }

    const limitParam = Number(req.nextUrl.searchParams.get('limit') ?? 25);
    const offsetParam = Number(req.nextUrl.searchParams.get('offset') ?? 0);
    const limit = Number.isFinite(limitParam) ? limitParam : 25;
    const offset = Number.isFinite(offsetParam) ? offsetParam : 0;

    const paystackConfig = getPaystackRuntimeConfig();
    const summary = await getCustomerWalletSummary(ctx.userId, { limit, offset });

    return NextResponse.json({
      ok: true,
      data: {
        ...summary,
        capabilities: {
          databaseConfigured: isDatabaseConfigured(),
          paystackConfigured: paystackConfig.isConfigured,
          paystackConfigurationIssue: paystackConfig.configurationIssue,
          paymentMode: 'TEST',
          minFundingKobo: MIN_WALLET_FUNDING_KOBO,
          maxFundingKobo: MAX_WALLET_FUNDING_KOBO,
        },
      },
    });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
