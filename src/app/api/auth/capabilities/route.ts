import { NextResponse } from 'next/server';
import {
  checkRequiredAuthTablesStatus,
  getAuthConfigDiagnostics,
} from '@/lib/auth/auth';
import { isEmailDeliveryConfigured } from '@/services/email/transactional-email';

export const dynamic = 'force-dynamic';

export async function GET() {
  const diagnostics = getAuthConfigDiagnostics();
  const tableStatus = diagnostics.databaseConfigured
    ? await checkRequiredAuthTablesStatus()
    : { databaseReachable: false, requiredAuthTablesPresent: false };
  const supplierKey = process.env.SUPPLIER_CREDENTIALS_KEY?.trim();

  return NextResponse.json({
    ok: true,
    data: {
      databaseConfigured: diagnostics.databaseConfigured,
      databaseReachable: tableStatus.databaseReachable,
      requiredAuthTablesPresent: tableStatus.requiredAuthTablesPresent,
      emailDeliveryConfigured: isEmailDeliveryConfigured(),
      authSecretConfigured: diagnostics.authSecretConfigured,
      authReady:
        diagnostics.authReady &&
        tableStatus.databaseReachable &&
        tableStatus.requiredAuthTablesPresent,
      environment: diagnostics.environment,
      baseUrlConfigured: diagnostics.baseUrlConfigured,
      baseUrlIsHttps: diagnostics.baseUrlIsHttps,
      cookieSecureMode: diagnostics.cookieSecureMode,
      cookieSameSite: diagnostics.cookieSameSite,
      supplierEncryptionConfigured: Boolean(supplierKey && supplierKey.length >= 32),
    },
  });
}
