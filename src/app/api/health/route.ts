import { NextResponse } from 'next/server';
import { appConfig } from '@/config/app';
import { checkDatabaseHealth } from '@/services/database/client';
import { isEmailDeliveryConfigured } from '@/services/email/transactional-email';
import { getPaystackRuntimeConfig } from '@/services/payments/paystack-validator';

export async function GET() {
  const dbHealth = await checkDatabaseHealth();
  const paystack = getPaystackRuntimeConfig();

  return NextResponse.json({
    ok: true,
    data: {
      service: 'datara',
      phase: appConfig.phase,
      databaseConfigured: dbHealth.configured,
      databaseReachable: dbHealth.reachable,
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
