/**
 * Paystack Test-Mode Payment Gateway Adapter
 *
 * Implements the PaymentGateway interface using official Paystack REST endpoints.
 * Strictly blocked from running in live mode during Phase 03.
 */

import { ApplicationError } from '@/lib/security/errors';
import { assertIntegerKobo } from '@/lib/utils/currency';
import { PaymentStatus } from '@/types/domain';
import {
  UnconfiguredPaymentGateway,
  type InitializePaymentInput,
  type InitializePaymentResult,
  type PaymentGateway,
  type VerifiedPaymentResult,
} from './gateway.interface';
import {
  evaluatePaystackVerificationData,
  getPaystackRuntimeConfig,
  resolvePaystackWebhookSecret,
  verifyPaystackHmacSignature,
  type PaystackTransactionData,
} from './paystack-validator';

interface PaystackInitializeApiResponse {
  status: boolean;
  message?: string;
  data?: {
    authorization_url?: string;
    access_code?: string;
    reference?: string;
  };
}

interface PaystackVerifyApiResponse {
  status: boolean;
  message?: string;
  data?: PaystackTransactionData;
}

export interface ExtendedInitializePaymentResult extends InitializePaymentResult {
  readonly accessCode: string;
}

export interface ExtendedVerifiedPaymentResult extends VerifiedPaymentResult {
  readonly rawData: PaystackTransactionData | undefined;
}

export class PaystackTestGateway implements PaymentGateway {
  readonly providerName = 'PAYSTACK';

  private getRequiredTestSecret(): { secretKey: string; baseUrl: string } {
    const config = getPaystackRuntimeConfig();
    if (!config.isConfigured) {
      throw new ApplicationError(
        'INTERNAL_ERROR',
        config.configurationIssue ?? 'Paystack test mode is not configured.',
        503,
      );
    }
    const secretKey = process.env.PAYSTACK_SECRET_KEY!.trim();
    return { secretKey, baseUrl: config.baseUrl };
  }

  async initializeCharge(input: InitializePaymentInput): Promise<ExtendedInitializePaymentResult> {
    assertIntegerKobo(input.amountKobo);
    const { secretKey, baseUrl } = this.getRequiredTestSecret();

    const paystackChannels =
      input.channel === 'PAYSTACK_TRANSFER'
        ? ['bank_transfer']
        : input.channel === 'PAYSTACK_USSD'
          ? ['ussd']
          : ['card', 'bank_transfer', 'ussd'];

    const response = await fetch(`${baseUrl}/transaction/initialize`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: input.email,
        amount: input.amountKobo,
        currency: 'NGN',
        reference: input.orderReference,
        callback_url: input.callbackUrl,
        channels: paystackChannels,
        metadata: {
          userId: input.userId,
          purpose: 'WALLET_FUNDING',
          paymentMode: 'TEST',
          idempotencyKey: input.idempotencyKey,
        },
      }),
      signal: AbortSignal.timeout(15_000),
    });

    const payload = (await response.json().catch(() => null)) as PaystackInitializeApiResponse | null;

    if (!response.ok || !payload?.status || !payload.data?.authorization_url) {
      throw new ApplicationError(
        'INTERNAL_ERROR',
        payload?.message || 'Unable to initialize Paystack test transaction.',
        502,
      );
    }

    return {
      providerReference: payload.data.reference || input.orderReference,
      authorizationUrl: payload.data.authorization_url,
      accessCode: payload.data.access_code || '',
    };
  }

  async verifyTransaction(providerReference: string): Promise<ExtendedVerifiedPaymentResult> {
    const { secretKey, baseUrl } = this.getRequiredTestSecret();
    const safeRef = encodeURIComponent(providerReference);

    const response = await fetch(`${baseUrl}/transaction/verify/${safeRef}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(15_000),
    });

    const payload = (await response.json().catch(() => null)) as PaystackVerifyApiResponse | null;
    if (!response.ok || !payload?.status || !payload.data) {
      throw new ApplicationError(
        'INTERNAL_ERROR',
        payload?.message || 'Unable to verify Paystack transaction status.',
        502,
      );
    }

    const amountKobo =
      typeof payload.data.amount === 'number' && Number.isSafeInteger(payload.data.amount)
        ? payload.data.amount
        : 0;
    const evaluation = evaluatePaystackVerificationData(
      {
        reference: providerReference,
        amountKobo,
        currency: 'NGN',
      },
      payload.data,
    );

    return {
      providerReference: payload.data.reference || providerReference,
      amountKobo: evaluation.amountKobo,
      feeKobo: evaluation.feeKobo,
      status: evaluation.mappedStatus,
      paidAt: evaluation.paidAt,
      rawData: payload.data,
    };
  }

  verifyWebhookSignature(rawBody: string, signatureHeader: string): boolean {
    const secret = resolvePaystackWebhookSecret();
    if (!secret) {
      return false;
    }
    return verifyPaystackHmacSignature(rawBody, signatureHeader, secret);
  }
}

export function getPaymentGateway(): PaymentGateway | PaystackTestGateway {
  const config = getPaystackRuntimeConfig();
  if (!config.isConfigured) {
    return new UnconfiguredPaymentGateway();
  }
  return new PaystackTestGateway();
}

export { PaymentStatus };
