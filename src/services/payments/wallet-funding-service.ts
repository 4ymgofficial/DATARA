/**
 * Wallet Funding & Paystack Verification/Webhook Orchestration Service
 *
 * Coordinates:
 * - Idempotent wallet funding initialization (Paystack Test Mode only)
 * - Server-side transaction verification with amount/currency/ownership checks
 * - HMAC-SHA512 webhook signature validation, deduplication, and atomic ledger posting
 */

import crypto from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { getDb, isDatabaseConfigured } from '@/services/database/client';
import { auditEvents, payments, webhookEvents } from '@/services/database/schema';
import { ApplicationError } from '@/lib/security/errors';
import { maskIpAddress } from '@/lib/security/audit';
import { assertIntegerKobo } from '@/lib/utils/currency';
import { AccountRole, PaymentChannel, PaymentStatus, type KoboAmount } from '@/types/domain';
import {
  MIN_WALLET_FUNDING_KOBO,
  MAX_WALLET_FUNDING_KOBO,
} from '@/lib/validation/schemas';
import {
  creditWalletFromVerifiedPayment,
  reverseSuccessfulPayment,
} from '@/services/wallet/ledger-service';
import { canTransitionPaymentStatus } from '@/services/wallet/ledger-math';
import {
  PaystackTestGateway,
  getPaymentGateway,
} from './paystack-gateway';
import {
  evaluatePaystackVerificationData,
  generatePaymentReference,
  getPaystackRuntimeConfig,
  resolvePaystackWebhookSecret,
  sanitizeWebhookPayloadSummary,
  verifyPaystackHmacSignature,
  type PaystackTransactionData,
} from './paystack-validator';

export async function initializeWalletFunding(params: {
  readonly userId: string;
  readonly email: string;
  readonly amountKobo: KoboAmount;
  readonly channel: PaymentChannel;
  readonly idempotencyKey?: string;
  readonly callbackBaseUrl: string;
  readonly ipAddress?: string | null;
}) {
  assertIntegerKobo(params.amountKobo);

  if (
    params.amountKobo < MIN_WALLET_FUNDING_KOBO ||
    params.amountKobo > MAX_WALLET_FUNDING_KOBO
  ) {
    throw new ApplicationError(
      'VALIDATION_ERROR',
      `Funding amount must be between ${MIN_WALLET_FUNDING_KOBO} and ${MAX_WALLET_FUNDING_KOBO} kobo.`,
      400,
    );
  }

  if (!isDatabaseConfigured()) {
    throw new ApplicationError(
      'INTERNAL_ERROR',
      'PostgreSQL DATABASE_URL is not configured in this environment.',
      503,
    );
  }

  const runtimeConfig = getPaystackRuntimeConfig();
  if (!runtimeConfig.isConfigured) {
    throw new ApplicationError(
      'INTERNAL_ERROR',
      runtimeConfig.configurationIssue ?? 'Paystack test mode is not configured.',
      503,
    );
  }

  const idempotencyKey =
    params.idempotencyKey?.trim() || `FUND_${crypto.randomUUID()}`;
  const db = getDb();

  // Check existing payment by (userId, idempotencyKey)
  const [existing] = await db
    .select()
    .from(payments)
    .where(and(eq(payments.userId, params.userId), eq(payments.idempotencyKey, idempotencyKey)))
    .limit(1);

  if (existing) {
    if (existing.amountKobo !== params.amountKobo) {
      throw new ApplicationError(
        'IDEMPOTENCY_CONFLICT',
        'Idempotency key was already used with a different funding amount.',
        409,
      );
    }

    if (
      (existing.status === PaymentStatus.INITIALIZED ||
        existing.status === PaymentStatus.PENDING) &&
      existing.authorizationUrl
    ) {
      return {
        reused: true,
        payment: existing,
        authorizationUrl: existing.authorizationUrl,
      };
    }

    throw new ApplicationError(
      'IDEMPOTENCY_CONFLICT',
      `Payment ${existing.reference} with this idempotency key is already ${existing.status}.`,
      409,
    );
  }

  const reference = generatePaymentReference('PC-FUND');
  const callbackUrl = `${params.callbackBaseUrl.replace(/\/+$/, '')}/dashboard/wallet?reference=${encodeURIComponent(reference)}`;

  const [createdPayment] = await db
    .insert(payments)
    .values({
      userId: params.userId,
      reference,
      idempotencyKey,
      gatewayProvider: 'PAYSTACK',
      channel: params.channel,
      purpose: 'WALLET_FUNDING',
      paymentMode: 'TEST',
      currency: 'NGN',
      amountKobo: params.amountKobo,
      feeKobo: 0,
      status: PaymentStatus.INITIALIZED,
      metadata: {
        paymentMode: 'TEST',
        purpose: 'WALLET_FUNDING',
      },
    })
    .returning();

  const gateway = getPaymentGateway();
  if (!(gateway instanceof PaystackTestGateway)) {
    throw new ApplicationError(
      'INTERNAL_ERROR',
      'Paystack test gateway is unavailable in this environment.',
      503,
    );
  }

  try {
    const initResult = await gateway.initializeCharge({
      orderReference: reference,
      userId: params.userId,
      email: params.email,
      amountKobo: params.amountKobo,
      channel: params.channel,
      callbackUrl,
      idempotencyKey,
    });

    const [updatedPayment] = await db
      .update(payments)
      .set({
        status: PaymentStatus.PENDING,
        gatewayReference: initResult.providerReference,
        authorizationUrl: initResult.authorizationUrl,
        accessCode: initResult.accessCode || null,
        gatewayStatus: 'initialized',
        updatedAt: new Date(),
      })
      .where(eq(payments.id, createdPayment.id))
      .returning();

    await db.insert(auditEvents).values({
      actorUserId: params.userId,
      actorRole: AccountRole.CUSTOMER,
      action: 'WALLET_FUNDING_INITIALIZED',
      resourceType: 'Payment',
      resourceId: createdPayment.id,
      ipAddressMasked: maskIpAddress(params.ipAddress),
      metadata: {
        reference,
        amountKobo: params.amountKobo,
        paymentMode: 'TEST',
      },
    });

    return {
      reused: false,
      payment: updatedPayment,
      authorizationUrl: initResult.authorizationUrl,
    };
  } catch (error) {
    await db
      .update(payments)
      .set({
        status: PaymentStatus.FAILED,
        gatewayStatus: 'init_failed',
        gatewayResponseMessage:
          error instanceof ApplicationError ? error.message : 'Paystack initialization failed.',
        updatedAt: new Date(),
      })
      .where(eq(payments.id, createdPayment.id));

    throw error;
  }
}

export async function verifyWalletFunding(params: {
  readonly reference: string;
  readonly userId: string;
  readonly actorRole: AccountRole;
  readonly ipAddress?: string | null;
}) {
  if (!isDatabaseConfigured()) {
    throw new ApplicationError(
      'INTERNAL_ERROR',
      'PostgreSQL DATABASE_URL is not configured in this environment.',
      503,
    );
  }

  const db = getDb();
  const [payment] = await db
    .select()
    .from(payments)
    .where(eq(payments.reference, params.reference))
    .limit(1);

  if (!payment) {
    throw new ApplicationError('NOT_FOUND', 'Payment reference not found.', 404);
  }

  // Ownership check prevents verifying or inspecting another user's payment
  if (params.actorRole !== AccountRole.ADMIN && payment.userId !== params.userId) {
    throw new ApplicationError(
      'FORBIDDEN',
      'You are not authorized to verify this payment reference.',
      403,
    );
  }

  // Idempotent return if already credited
  if (payment.status === PaymentStatus.SUCCESSFUL && payment.creditedAt) {
    return {
      alreadyCredited: true,
      payment,
      ledgerTransactionId: null as string | null,
    };
  }

  if (
    payment.status === PaymentStatus.FAILED ||
    payment.status === PaymentStatus.ABANDONED ||
    payment.status === PaymentStatus.REVERSED
  ) {
    return {
      alreadyCredited: false,
      payment,
      ledgerTransactionId: null as string | null,
    };
  }

  const gateway = getPaymentGateway();
  if (!(gateway instanceof PaystackTestGateway)) {
    throw new ApplicationError(
      'INTERNAL_ERROR',
      'Paystack test verification is unavailable because Paystack test credentials are not configured.',
      503,
    );
  }

  const verified = await gateway.verifyTransaction(payment.reference);
  const evaluation = evaluatePaystackVerificationData(
    {
      reference: payment.reference,
      amountKobo: payment.amountKobo,
      currency: payment.currency,
    },
    verified.rawData,
  );

  if (evaluation.valid && evaluation.mappedStatus === PaymentStatus.SUCCESSFUL) {
    const creditResult = await creditWalletFromVerifiedPayment({
      paymentId: payment.id,
      gatewayReference: verified.providerReference,
      gatewayStatus: evaluation.gatewayStatus,
      gatewayResponseMessage: evaluation.gatewayResponseMessage,
      channel: evaluation.channel,
      feeKobo: evaluation.feeKobo,
      verifiedAt: evaluation.paidAt ? new Date(evaluation.paidAt) : new Date(),
      actorUserId: params.userId,
      actorRole: params.actorRole,
      ipAddress: params.ipAddress,
      source: 'VERIFY_API',
    });

    return {
      alreadyCredited: creditResult.alreadyCredited,
      payment: creditResult.payment,
      walletBalanceKobo: creditResult.walletBalanceKobo,
      ledgerTransactionId: creditResult.ledgerTransactionId,
    };
  }

  const nextStatus = evaluation.mappedStatus;
  if (
    nextStatus !== payment.status &&
    canTransitionPaymentStatus(payment.status as PaymentStatus, nextStatus)
  ) {
    const [updated] = await db
      .update(payments)
      .set({
        status: nextStatus,
        channel: evaluation.channel,
        feeKobo: evaluation.feeKobo,
        gatewayStatus: evaluation.gatewayStatus,
        gatewayResponseMessage: evaluation.failureReason ?? evaluation.gatewayResponseMessage,
        updatedAt: new Date(),
      })
      .where(eq(payments.id, payment.id))
      .returning();

    await db.insert(auditEvents).values({
      actorUserId: params.userId,
      actorRole: params.actorRole,
      action: `WALLET_FUNDING_${nextStatus}`,
      resourceType: 'Payment',
      resourceId: payment.id,
      ipAddressMasked: maskIpAddress(params.ipAddress),
      metadata: {
        reference: payment.reference,
        gatewayStatus: evaluation.gatewayStatus,
        reason: evaluation.failureReason,
      },
    });

    return {
      alreadyCredited: false,
      payment: updated,
      ledgerTransactionId: null as string | null,
    };
  }

  return {
    alreadyCredited: false,
    payment,
    ledgerTransactionId: null as string | null,
  };
}

interface PaystackWebhookEnvelope {
  readonly event?: string;
  readonly data?: PaystackTransactionData & {
    readonly transaction_reference?: string;
  };
}

export async function processPaystackWebhook(params: {
  readonly rawBody: string;
  readonly signatureHeader: string | null;
  readonly ipAddress?: string | null;
}) {
  const runtimeConfig = getPaystackRuntimeConfig();
  if (runtimeConfig.paymentMode !== 'test') {
    throw new ApplicationError(
      'FORBIDDEN',
      'Live payment webhooks are disabled in Phase 03.',
      403,
    );
  }

  const webhookSecret = resolvePaystackWebhookSecret();
  if (!webhookSecret) {
    throw new ApplicationError(
      'INTERNAL_ERROR',
      'Paystack webhook secret is not configured in this environment.',
      503,
    );
  }

  const signatureValid = verifyPaystackHmacSignature(
    params.rawBody,
    params.signatureHeader,
    webhookSecret,
  );

  if (!signatureValid) {
    if (isDatabaseConfigured()) {
      const db = getDb();
      await db.insert(auditEvents).values({
        actorUserId: null,
        actorRole: 'SYSTEM',
        action: 'PAYSTACK_WEBHOOK_SIGNATURE_REJECTED',
        resourceType: 'WebhookEvent',
        resourceId: 'unverified',
        ipAddressMasked: maskIpAddress(params.ipAddress),
        metadata: {
          hasSignatureHeader: Boolean(params.signatureHeader),
        },
      });
    }
    throw new ApplicationError('UNAUTHORIZED', 'Invalid Paystack webhook signature.', 401);
  }

  if (!isDatabaseConfigured()) {
    throw new ApplicationError(
      'INTERNAL_ERROR',
      'PostgreSQL DATABASE_URL is not configured in this environment.',
      503,
    );
  }

  let parsedPayload: PaystackWebhookEnvelope;
  try {
    parsedPayload = JSON.parse(params.rawBody) as PaystackWebhookEnvelope;
  } catch {
    throw new ApplicationError('VALIDATION_ERROR', 'Malformed webhook JSON payload.', 400);
  }

  const eventType = parsedPayload.event?.trim() || 'unknown';
  const data = parsedPayload.data;
  const reference = data?.reference?.trim() || data?.transaction_reference?.trim() || null;
  const payloadHash = crypto.createHash('sha256').update(params.rawBody, 'utf8').digest('hex');
  const eventIdPart = data?.id !== undefined ? String(data.id) : reference ?? payloadHash.slice(0, 24);
  const externalEventId = `${eventType}:${eventIdPart}`;
  const payloadSummary = sanitizeWebhookPayloadSummary(eventType, data);

  const db = getDb();

  // Deduplicate exact webhook events idempotently
  const [existingEvent] = await db
    .select()
    .from(webhookEvents)
    .where(
      and(
        eq(webhookEvents.provider, 'PAYSTACK'),
        eq(webhookEvents.externalEventId, externalEventId),
      ),
    )
    .limit(1);

  if (existingEvent && existingEvent.processingStatus === 'PROCESSED') {
    return {
      duplicate: true,
      eventType,
      reference,
      status: existingEvent.processingStatus,
    };
  }

  let webhookRecordId = existingEvent?.id;
  if (!webhookRecordId) {
    const [inserted] = await db
      .insert(webhookEvents)
      .values({
        provider: 'PAYSTACK',
        eventType,
        externalEventId,
        paymentReference: reference,
        signatureVerified: true,
        payloadHash,
        payloadSummary,
        processingStatus: 'RECEIVED',
      })
      .onConflictDoNothing()
      .returning({ id: webhookEvents.id });

    if (!inserted) {
      return {
        duplicate: true,
        eventType,
        reference,
        status: 'PROCESSED',
      };
    }
    webhookRecordId = inserted.id;
  }

  const markWebhookProcessed = async (
    processingStatus: 'PROCESSED' | 'IGNORED' | 'FAILED',
    failureReason?: string,
  ) => {
    await db
      .update(webhookEvents)
      .set({
        processingStatus,
        failureReason: failureReason ?? null,
        processedAt: new Date(),
      })
      .where(eq(webhookEvents.id, webhookRecordId!));
  };

  if (!reference) {
    await markWebhookProcessed('IGNORED', 'Webhook event did not include a transaction reference.');
    return { duplicate: false, eventType, reference: null, status: 'IGNORED' };
  }

  const [payment] = await db
    .select()
    .from(payments)
    .where(eq(payments.reference, reference))
    .limit(1);

  if (!payment) {
    await markWebhookProcessed('IGNORED', 'Unknown transaction reference.');
    return { duplicate: false, eventType, reference, status: 'IGNORED' };
  }

  try {
    if (eventType === 'charge.success') {
      const evaluation = evaluatePaystackVerificationData(
        {
          reference: payment.reference,
          amountKobo: payment.amountKobo,
          currency: payment.currency,
        },
        data,
      );

      if (!evaluation.valid || evaluation.mappedStatus !== PaymentStatus.SUCCESSFUL) {
        await db
          .update(payments)
          .set({
            status: PaymentStatus.FAILED,
            gatewayStatus: evaluation.gatewayStatus,
            gatewayResponseMessage: evaluation.failureReason,
            updatedAt: new Date(),
          })
          .where(eq(payments.id, payment.id));

        await markWebhookProcessed('FAILED', evaluation.failureReason ?? 'Webhook verification mismatch');
        return { duplicate: false, eventType, reference, status: 'FAILED' };
      }

      await creditWalletFromVerifiedPayment({
        paymentId: payment.id,
        gatewayReference: data?.reference ?? payment.reference,
        gatewayStatus: evaluation.gatewayStatus,
        gatewayResponseMessage: evaluation.gatewayResponseMessage,
        channel: evaluation.channel,
        feeKobo: evaluation.feeKobo,
        verifiedAt: evaluation.paidAt ? new Date(evaluation.paidAt) : new Date(),
        actorUserId: null,
        actorRole: 'SYSTEM',
        ipAddress: params.ipAddress,
        source: 'WEBHOOK',
      });

      await markWebhookProcessed('PROCESSED');
      return { duplicate: false, eventType, reference, status: 'PROCESSED' };
    }

    if (eventType === 'charge.failed') {
      if (canTransitionPaymentStatus(payment.status as PaymentStatus, PaymentStatus.FAILED)) {
        await db
          .update(payments)
          .set({
            status: PaymentStatus.FAILED,
            gatewayStatus: data?.status ?? 'failed',
            gatewayResponseMessage: data?.gateway_response ?? 'Payment failed at gateway.',
            updatedAt: new Date(),
          })
          .where(eq(payments.id, payment.id));
      }
      await markWebhookProcessed('PROCESSED');
      return { duplicate: false, eventType, reference, status: 'PROCESSED' };
    }

    if (eventType === 'refund.processed' || eventType === 'charge.dispute.create') {
      if (payment.status === PaymentStatus.SUCCESSFUL && payment.creditedAt) {
        await reverseSuccessfulPayment({
          paymentId: payment.id,
          reason: `Gateway webhook event ${eventType}`,
          actorUserId: null,
          actorRole: 'SYSTEM',
          ipAddress: params.ipAddress,
          source: 'WEBHOOK',
        });
      }
      await markWebhookProcessed('PROCESSED');
      return { duplicate: false, eventType, reference, status: 'PROCESSED' };
    }

    await markWebhookProcessed('IGNORED', `Unhandled Paystack event type: ${eventType}`);
    return { duplicate: false, eventType, reference, status: 'IGNORED' };
  } catch (error) {
    await markWebhookProcessed(
      'FAILED',
      error instanceof Error ? error.message : 'Unexpected webhook processing error.',
    );
    throw error;
  }
}
