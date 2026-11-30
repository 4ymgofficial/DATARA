import { NextResponse } from 'next/server';
import { appConfig } from '@/config/app';
import {
  checkRequiredAuthTablesStatus,
  getAuthConfigDiagnostics,
} from '@/lib/auth/auth';
import { checkDatabaseHealth } from '@/services/database/client';
import { isEmailDeliveryConfigured } from '@/services/email/transactional-email';
import { getPaystackRuntimeConfig } from '@/services/payments/paystack-validator';

export const dynamic = 'force-dynamic';

export async function GET() {
  const dbHealth = await checkDatabaseHealth();
  const authDiagnostics = getAuthConfigDiagnostics();
  const authTables = dbHealth.reachable
    ? await checkRequiredAuthTablesStatus()
    : { databaseReachable: dbHealth.reachable, requiredAuthTablesPresent: false };
  const paystack = getPaystackRuntimeConfig();

  return NextResponse.json({
    ok: true,
    data: {
      service: 'datara',
      phase: appConfig.phase,
      databaseConfigured: dbHealth.configured,
      databaseReachable: dbHealth.reachable,
      authSecretConfigured: authDiagnostics.authSecretConfigured,
      authReady:
        authDiagnostics.authReady &&
        dbHealth.reachable &&
        authTables.requiredAuthTablesPresent,
      requiredAuthTablesPresent: authTables.requiredAuthTablesPresent,
      baseUrlConfigured: authDiagnostics.baseUrlConfigured,
      baseUrlIsHttps: authDiagnostics.baseUrlIsHttps,
      emailDeliveryConfigured: isEmailDeliveryConfigured(),
      paymentMode: paystack.paymentMode,
      paystackTestConfigured: paystack.isConfigured,
      catalogueLive: appConfig.catalogueLive,
      pricingEngineLive: appConfig.pricingEngineLive,
      livePaymentsEnabled: false,
      liveFulfilmentEnabled: appConfig.fulfilmentLive,
    },
    meta: {
      phase: appConfig.phase,
      timestamp: new Date().toISOString(),
    },
  });
}
