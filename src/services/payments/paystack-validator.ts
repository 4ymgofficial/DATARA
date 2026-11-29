/**
 * Paystack Test-Mode Configuration, Signature & Response Verification Helpers
 *
 * Strictly enforces Paystack test-mode boundaries for Phase 03.
 * Never exposes secret keys and never accepts live secret keys or non-NGN currency.
 */

import crypto from 'node:crypto';
import { PaymentChannel, PaymentStatus, type KoboAmount } from '@/types/domain';
import { assertIntegerKobo } from '@/lib/utils/currency';

export interface PaystackRuntimeConfig {
  readonly paymentMode: 'test' | 'live' | 'invalid';
  readonly baseUrl: string;
  readonly hasSecretKey: boolean;
  readonly isTestSecretKey: boolean;
  readonly hasPublicKey: boolean;
  readonly isTestPublicKey: boolean;
  readonly isConfigured: boolean;
  readonly configurationIssue: string | null;
}

export function getPaystackRuntimeConfig(): PaystackRuntimeConfig {
  const rawMode = (process.env.PAYMENT_MODE?.trim() || 'test').toLowerCase();
  const baseUrl = (process.env.PAYSTACK_BASE_URL?.trim() || 'https://api.paystack.co').replace(
    /\/+$/,
    '',
  );
  const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim() || '';
  const publicKey = process.env.PAYSTACK_PUBLIC_KEY?.trim() || '';

  const hasSecretKey = secretKey.length > 0;
  const isTestSecretKey = secretKey.startsWith('sk_test_');
  const hasPublicKey = publicKey.length > 0;
  const isTestPublicKey = !hasPublicKey || publicKey.startsWith('pk_test_');

  if (rawMode === 'live') {
    return {
      paymentMode: 'live',
      baseUrl,
      hasSecretKey,
      isTestSecretKey,
      hasPublicKey,
      isTestPublicKey,
      isConfigured: false,
      configurationIssue: 'Live payment mode is strictly disabled in Phase 03. Set PAYMENT_MODE=test.',
    };
  }

  if (rawMode !== 'test') {
    return {
      paymentMode: 'invalid',
      baseUrl,
      hasSecretKey,
      isTestSecretKey,
      hasPublicKey,
      isTestPublicKey,
      isConfigured: false,
      configurationIssue: 'PAYMENT_MODE must be set to "test".',
    };
  }

  if (!hasSecretKey) {
    return {
      paymentMode: 'test',
      baseUrl,
      hasSecretKey: false,
      isTestSecretKey: false,
      hasPublicKey,
      isTestPublicKey,
      isConfigured: false,
      configurationIssue: 'PAYSTACK_SECRET_KEY is not configured in this environment.',
    };
  }

  if (!isTestSecretKey || secretKey.startsWith('sk_live_')) {
    return {
      paymentMode: 'test',
      baseUrl,
      hasSecretKey: true,
      isTestSecretKey: false,
      hasPublicKey,
      isTestPublicKey,
      isConfigured: false,
      configurationIssue:
        'Only Paystack test secret keys (sk_test_...) are permitted in Phase 03.',
    };
  }

  if (publicKey.startsWith('pk_live_')) {
    return {
      paymentMode: 'test',
      baseUrl,
      hasSecretKey: true,
      isTestSecretKey: true,
      hasPublicKey: true,
      isTestPublicKey: false,
      isConfigured: false,
      configurationIssue:
        'Only Paystack test public keys (pk_test_...) are permitted in Phase 03.',
    };
  }

  return {
    paymentMode: 'test',
    baseUrl,
    hasSecretKey: true,
    isTestSecretKey: true,
    hasPublicKey,
    isTestPublicKey,
    isConfigured: true,
    configurationIssue: null,
  };
}

export function resolvePaystackWebhookSecret(): string | null {
  const explicit = process.env.PAYSTACK_WEBHOOK_SECRET?.trim();
  if (explicit) return explicit;
  const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
  return secretKey || null;
}

/**
 * Official Paystack Webhook Signature Verification:
 * HMAC-SHA512 of raw UTF-8 request body using the configured secret key,
 * verified via constant-time comparison.
 */
export function verifyPaystackHmacSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  secret: string,
): boolean {
  if (!signatureHeader || !secret) {
    return false;
  }

  const normalizedIncoming = signatureHeader.trim().toLowerCase();
  if (!/^[a-f0-9]{128}$/.test(normalizedIncoming)) {
    return false;
  }

  const expectedHex = crypto
    .createHmac('sha512', secret)
    .update(rawBody, 'utf8')
    .digest('hex')
    .toLowerCase();

  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const incomingBuf = Buffer.from(normalizedIncoming, 'utf8');

  if (expectedBuf.length !== incomingBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, incomingBuf);
}

export function generatePaymentReference(prefix = 'PC-FUND'): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const suffix = crypto.randomBytes(5).toString('hex').toUpperCase();
  return `${prefix}-${stamp}-${suffix}`;
}

export function mapPaystackChannel(rawChannel: string | null | undefined): PaymentChannel {
  switch (rawChannel?.toLowerCase()) {
    case 'bank_transfer':
    case 'dedicated_nuban':
    case 'bank':
      return PaymentChannel.PAYSTACK_TRANSFER;
    case 'ussd':
      return PaymentChannel.PAYSTACK_USSD;
    case 'card':
    default:
      return PaymentChannel.PAYSTACK_CARD;
  }
}

export interface PaystackTransactionData {
  readonly id?: number | string;
  readonly status?: string;
  readonly reference?: string;
  readonly amount?: number;
  readonly fees?: number | null;
  readonly currency?: string;
  readonly channel?: string;
  readonly paid_at?: string | null;
  readonly gateway_response?: string | null;
}

export interface PaystackVerificationEvaluation {
  readonly valid: boolean;
  readonly mappedStatus: PaymentStatus;
  readonly amountKobo: KoboAmount;
  readonly feeKobo: KoboAmount;
  readonly channel: PaymentChannel;
  readonly gatewayStatus: string;
  readonly gatewayResponseMessage: string | null;
  readonly paidAt: string | null;
  readonly failureReason: string | null;
}

export function evaluatePaystackVerificationData(
  expected: {
    readonly reference: string;
    readonly amountKobo: KoboAmount;
    readonly currency: string;
  },
  data: PaystackTransactionData | null | undefined,
): PaystackVerificationEvaluation {
  assertIntegerKobo(expected.amountKobo);

  if (!data || typeof data !== 'object') {
    return {
      valid: false,
      mappedStatus: PaymentStatus.FAILED,
      amountKobo: 0,
      feeKobo: 0,
      channel: PaymentChannel.PAYSTACK_CARD,
      gatewayStatus: 'missing_data',
      gatewayResponseMessage: 'Missing Paystack transaction data.',
      paidAt: null,
      failureReason: 'Paystack response did not include transaction data.',
    };
  }

  const gatewayStatus = (data.status ?? 'unknown').toLowerCase();
  const channel = mapPaystackChannel(data.channel);
  const feeKobo =
    typeof data.fees === 'number' && Number.isSafeInteger(data.fees) && data.fees >= 0
      ? data.fees
      : 0;
  const amountKobo =
    typeof data.amount === 'number' && Number.isSafeInteger(data.amount) ? data.amount : -1;
  const currency = (data.currency ?? '').toUpperCase();

  if (data.reference !== expected.reference) {
    return {
      valid: false,
      mappedStatus: PaymentStatus.FAILED,
      amountKobo: Math.max(0, amountKobo),
      feeKobo,
      channel,
      gatewayStatus,
      gatewayResponseMessage: data.gateway_response ?? null,
      paidAt: data.paid_at ?? null,
      failureReason: 'Paystack transaction reference mismatch.',
    };
  }

  if (currency !== expected.currency.toUpperCase()) {
    return {
      valid: false,
      mappedStatus: PaymentStatus.FAILED,
      amountKobo: Math.max(0, amountKobo),
      feeKobo,
      channel,
      gatewayStatus,
      gatewayResponseMessage: data.gateway_response ?? null,
      paidAt: data.paid_at ?? null,
      failureReason: `Currency mismatch: expected ${expected.currency}, received ${currency || 'UNKNOWN'}.`,
    };
  }

  if (gatewayStatus === 'success') {
    if (amountKobo !== expected.amountKobo) {
      return {
        valid: false,
        mappedStatus: PaymentStatus.FAILED,
        amountKobo: Math.max(0, amountKobo),
        feeKobo,
        channel,
        gatewayStatus,
        gatewayResponseMessage: data.gateway_response ?? null,
        paidAt: data.paid_at ?? null,
        failureReason: `Amount mismatch: expected ${expected.amountKobo} kobo, received ${amountKobo} kobo.`,
      };
    }

    return {
      valid: true,
      mappedStatus: PaymentStatus.SUCCESSFUL,
      amountKobo,
      feeKobo,
      channel,
      gatewayStatus,
      gatewayResponseMessage: data.gateway_response ?? 'Approved',
      paidAt: data.paid_at ?? null,
      failureReason: null,
    };
  }

  if (gatewayStatus === 'abandoned') {
    return {
      valid: true,
      mappedStatus: PaymentStatus.ABANDONED,
      amountKobo: Math.max(0, amountKobo),
      feeKobo,
      channel,
      gatewayStatus,
      gatewayResponseMessage: data.gateway_response ?? 'Checkout abandoned',
      paidAt: null,
      failureReason: 'Customer did not complete Paystack checkout.',
    };
  }

  if (gatewayStatus === 'reversed') {
    return {
      valid: true,
      mappedStatus: PaymentStatus.REVERSED,
      amountKobo: Math.max(0, amountKobo),
      feeKobo,
      channel,
      gatewayStatus,
      gatewayResponseMessage: data.gateway_response ?? 'Transaction reversed',
      paidAt: data.paid_at ?? null,
      failureReason: 'Transaction was reversed at gateway.',
    };
  }

  if (gatewayStatus === 'pending' || gatewayStatus === 'ongoing' || gatewayStatus === 'queued') {
    return {
      valid: true,
      mappedStatus: PaymentStatus.PENDING,
      amountKobo: Math.max(0, amountKobo),
      feeKobo,
      channel,
      gatewayStatus,
      gatewayResponseMessage: data.gateway_response ?? 'Transaction pending',
      paidAt: null,
      failureReason: null,
    };
  }

  return {
    valid: true,
    mappedStatus: PaymentStatus.FAILED,
    amountKobo: Math.max(0, amountKobo),
    feeKobo,
    channel,
    gatewayStatus,
    gatewayResponseMessage: data.gateway_response ?? 'Transaction failed',
    paidAt: null,
    failureReason: data.gateway_response ?? 'Paystack transaction failed.',
  };
}

export function sanitizeWebhookPayloadSummary(
  eventType: string,
  data: PaystackTransactionData | undefined,
): Record<string, string | number | boolean | null> {
  return {
    event: eventType,
    transactionId: data?.id !== undefined ? String(data.id) : null,
    reference: data?.reference ?? null,
    status: data?.status ?? null,
    amountKobo:
      typeof data?.amount === 'number' && Number.isSafeInteger(data.amount) ? data.amount : null,
    currency: data?.currency ?? null,
    channel: data?.channel ?? null,
  };
}
