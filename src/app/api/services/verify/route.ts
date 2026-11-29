import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuthenticatedApiUser } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { verifyElectricityMeter, verifyTvDecoder } from '@/services/verification/account-verification';

export const dynamic = 'force-dynamic';

const verificationSchema = z.object({
  serviceType: z.enum(['ELECTRICITY', 'TV']),
  providerCode: z.string().min(2).max(32),
  identifier: z.string().min(5).max(32),
  meterType: z.enum(['PREPAID', 'POSTPAID']).optional(),
});

export async function POST(req: NextRequest) {
  try {
    await requireAuthenticatedApiUser(req.headers);
    const body = await req.json().catch(() => null);

    const parsed = verificationSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApplicationError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid verification request parameters.',
        400,
      );
    }

    const { serviceType, providerCode, identifier, meterType } = parsed.data;

    if (serviceType === 'ELECTRICITY') {
      const result = await verifyElectricityMeter({
        providerCode,
        meterNumber: identifier,
        meterType: meterType ?? 'PREPAID',
      });
      return NextResponse.json({ ok: true, data: result });
    } else {
      const result = await verifyTvDecoder({
        providerCode,
        smartcardNumber: identifier,
      });
      return NextResponse.json({ ok: true, data: result });
    }
  } catch (err) {
    const status = err instanceof ApplicationError ? err.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(err), { status });
  }
}
