import { NextResponse } from 'next/server';
import { isDatabaseConfigured } from '@/services/database/client';
import { isEmailDeliveryConfigured } from '@/services/email/transactional-email';

export async function GET() {
  const authSecret = process.env.BETTER_AUTH_SECRET?.trim();
  const supplierKey = process.env.SUPPLIER_CREDENTIALS_KEY?.trim();

  return NextResponse.json({
    ok: true,
    data: {
      databaseConfigured: isDatabaseConfigured(),
      emailDeliveryConfigured: isEmailDeliveryConfigured(),
      authSecretConfigured: Boolean(authSecret && authSecret.length >= 32),
      supplierEncryptionConfigured: Boolean(supplierKey && supplierKey.length >= 32),
    },
  });
}
