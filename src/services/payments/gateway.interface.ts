/**
 * Payment Gateway Service Interface (Phase 01 Contract)
 *
 * All payment provider integrations (e.g., Paystack) must sit behind this
 * interface. Browser redirects are NEVER trusted as payment confirmation;
 * verification requires server-side API verification and HMAC webhook checks.
 */

import type { KoboAmount, PaymentChannel, PaymentStatus } from '@/types/domain';

export interface InitializePaymentInput {
  readonly orderReference: string;
  readonly userId: string;
  readonly email: string;
  readonly amountKobo: KoboAmount;
  readonly channel: PaymentChannel;
  readonly callbackUrl: string;
  readonly idempotencyKey: string;
}

export interface InitializePaymentResult {
  readonly providerReference: string;
  readonly authorizationUrl: string;
}

export interface VerifiedPaymentResult {
  readonly providerReference: string;
  readonly amountKobo: KoboAmount;
  readonly feeKobo: KoboAmount;
  readonly status: PaymentStatus;
  readonly paidAt: string | null;
}

export interface PaymentGateway {
  readonly providerName: string;
  initializeCharge(input: InitializePaymentInput): Promise<InitializePaymentResult>;
  verifyTransaction(providerReference: string): Promise<VerifiedPaymentResult>;
  verifyWebhookSignature(rawBody: string, signatureHeader: string): boolean;
}

export class UnconfiguredPaymentGateway implements PaymentGateway {
  readonly providerName = 'UNCONFIGURED_PHASE_01';

  async initializeCharge(): Promise<InitializePaymentResult> {
    throw new Error('Payment gateway integration is scheduled for Phase 03.');
  }

  async verifyTransaction(): Promise<VerifiedPaymentResult> {
    throw new Error('Payment transaction verification is scheduled for Phase 03.');
  }

  verifyWebhookSignature(): boolean {
    return false;
  }
}
