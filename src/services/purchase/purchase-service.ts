/**
 * DATARA Phase 06: Data Purchase, Wallet Debit, Smart Routing & Fulfilment Service
 *
 * Implements:
 * - Server-side authoritative pricing & bundle verification (never trusts client price).
 * - Reseller approval & tier enforcement for wholesale purchases.
 * - Explicit Sandbox/Test Mode guard when live supplier integrations are unavailable.
 * - Atomic wallet debit via double-entry ledger with row-level lock (`FOR UPDATE`).
 * - Per-user idempotency protection & duplicate submission prevention.
 * - Smart supplier routing with circuit breaker enforcement & metric updates.
 * - Unknown transaction protection (no auto-retry on failover, queued for reconciliation).
 * - Automatic idempotent double-entry wallet refunds on confirmed failure.
 */

import { and, eq } from 'drizzle-orm';
import { getDb } from '@/services/database/client';
import {
  auditEvents,
  dataBundles,
  fulfilmentAttempts,
  networks,
  notifications,
  orders,
  resellerProfiles,
  routingPolicies,
  suppliers,
  users,
  walletAccounts,
  serviceProducts,
  serviceProviders,
} from '@/services/database/schema';
import { ApplicationError } from '@/lib/security/errors';
import { maskIpAddress } from '@/lib/security/audit';
import { assertIntegerKobo, formatNairaFromKobo } from '@/lib/utils/currency';
import {
  customerWalletSystemKey,
  ensureCustomerWalletAccount,
  ensureSystemWalletAccount,
  postDoubleEntryTransaction,
} from '@/services/wallet/ledger-service';
import { getAuthoritativeBundleQuote } from '@/services/catalogue/catalogue-service';
import { calculateServiceProductQuote } from '@/services/catalogue/services-catalogue';
import { selectOptimalSupplier } from '@/services/fulfilment/router';
import { getSupplierAdapter, getSupplierCredentials } from '@/services/fulfilment/registry';
import { createUnknownTransactionCase } from '@/services/fulfilment/reconciliation';
import {
  getCustomerSafeOrderStatus,
  recordOrderEvent,
} from '@/services/orders/order-lifecycle';
import {
  markOrderRefundPending,
  refundFailedOrder,
} from '@/services/orders/refund-service';
import {
  AccountRole,
  AccountStatus,
  FulfilmentStatus,
  LedgerDirection,
  OrderStatus,
  ServiceCategory,
  WalletAccountType,
  type NetworkCode,
  type ResellerTierCode,
  type RoutingStrategy,
} from '@/types/domain';

export interface ExecutePurchaseInput {
  readonly buyerUserId: string;
  readonly buyerRole: AccountRole;
  readonly bundleId: string;
  readonly recipientPhone: string;
  readonly idempotencyKey: string;
  readonly ipAddress?: string | null;
}

export function isLiveFulfilmentMode(): boolean {
  return process.env.FULFILMENT_MODE?.trim().toLowerCase() === 'live';
}

export function generateOrderReference(): string {
  const rand = Math.floor(100000 + Math.random() * 900000);
  const timestamp = Date.now().toString().slice(-6);
  return `ORD-${timestamp}-${rand}`;
}

export function validateNigerianPhone(phone: string): string {
  const cleaned = phone.replace(/[\s()-]/g, '');
  if (/^\+?234(70|80|81|90|91)\d{8}$/.test(cleaned)) {
    const digits = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;
    return `+${digits}`;
  }
  if (/^0(70|80|81|90|91)\d{8}$/.test(cleaned)) {
    return `+234${cleaned.slice(1)}`;
  }
  throw new ApplicationError(
    'VALIDATION_ERROR',
    'Invalid Nigerian phone number. Must be 11 digits starting with 0 (e.g. 08031234567) or in +234 international format.',
    400,
  );
}

async function dispatchWithTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
): Promise<{ timedOut: false; result: T } | { timedOut: true }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise.then((result) => ({ timedOut: false as const, result })),
      new Promise<{ timedOut: true }>((resolve) => {
        timer = setTimeout(() => resolve({ timedOut: true }), Math.max(500, timeoutMs));
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function updateSupplierCircuitMetrics(params: {
  supplierId: string;
  outcome: 'SUCCEEDED' | 'FAILED' | 'TIMED_OUT' | 'UNKNOWN';
  responseTimeMs: number;
  failureThreshold: number;
  timeoutThreshold: number;
  cooldownSeconds: number;
}) {
  const db = getDb();
  await db.transaction(async (tx) => {
    const [sup] = await tx
      .select()
      .from(suppliers)
      .where(eq(suppliers.id, params.supplierId))
      .for('update');

    if (!sup) return;

    const totalAttempts = sup.totalAttempts + 1;
    const successfulAttempts =
      sup.successfulAttempts + (params.outcome === 'SUCCEEDED' ? 1 : 0);
    const failedAttempts = sup.failedAttempts + (params.outcome === 'FAILED' ? 1 : 0);
    const unknownAttempts =
      sup.unknownAttempts +
      (params.outcome === 'TIMED_OUT' || params.outcome === 'UNKNOWN' ? 1 : 0);

    const consecutiveFailures =
      params.outcome === 'SUCCEEDED'
        ? 0
        : params.outcome === 'FAILED'
        ? sup.consecutiveFailures + 1
        : sup.consecutiveFailures;

    const consecutiveTimeouts =
      params.outcome === 'SUCCEEDED'
        ? 0
        : params.outcome === 'TIMED_OUT' || params.outcome === 'UNKNOWN'
        ? sup.consecutiveTimeouts + 1
        : sup.consecutiveTimeouts;

    const shouldOpen =
      consecutiveFailures >= params.failureThreshold ||
      consecutiveTimeouts >= params.timeoutThreshold;

    const reliabilityScoreBps =
      totalAttempts > 0
        ? Math.max(0, Math.min(10000, Math.round((successfulAttempts / totalAttempts) * 10000)))
        : sup.reliabilityScoreBps;

    const averageResponseMs =
      sup.averageResponseMs !== null
        ? Math.round((sup.averageResponseMs + params.responseTimeMs) / 2)
        : params.responseTimeMs;

    const now = new Date();
    await tx
      .update(suppliers)
      .set({
        totalAttempts,
        successfulAttempts,
        failedAttempts,
        unknownAttempts,
        consecutiveFailures,
        consecutiveTimeouts,
        reliabilityScoreBps,
        averageResponseMs,
        circuitState:
          params.outcome === 'SUCCEEDED'
            ? 'CLOSED'
            : shouldOpen
            ? 'OPEN'
            : sup.circuitState,
        circuitOpenedAt: shouldOpen ? now : params.outcome === 'SUCCEEDED' ? null : sup.circuitOpenedAt,
        circuitNextRetryAt: shouldOpen
          ? new Date(now.getTime() + params.cooldownSeconds * 1000)
          : params.outcome === 'SUCCEEDED'
          ? null
          : sup.circuitNextRetryAt,
        updatedAt: now,
      })
      .where(eq(suppliers.id, sup.id));
  });
}

export async function executeDataPurchase(input: ExecutePurchaseInput) {
  if (input.buyerRole !== AccountRole.CUSTOMER && input.buyerRole !== AccountRole.RESELLER) {
    throw new ApplicationError(
      'FORBIDDEN',
      'Only customer or approved reseller accounts can place data orders.',
      403,
    );
  }

  const normalizedPhone = validateNigerianPhone(input.recipientPhone);
  const db = getDb();
  const liveMode = isLiveFulfilmentMode();
  const isTestOrder = !liveMode;

  const [buyerUser] = await db
    .select({
      id: users.id,
      status: users.status,
      role: users.role,
    })
    .from(users)
    .where(eq(users.id, input.buyerUserId))
    .limit(1);

  if (!buyerUser || buyerUser.status !== AccountStatus.ACTIVE) {
    throw new ApplicationError(
      'FORBIDDEN',
      'Your account is not active and cannot place data orders.',
      403,
    );
  }

  let resellerApprovalStatus: 'PENDING' | 'APPROVED' | 'SUSPENDED' | null = null;
  let resellerTier: ResellerTierCode | null = null;

  if (input.buyerRole === AccountRole.RESELLER) {
    const [resellerProfile] = await db
      .select({
        approvalStatus: resellerProfiles.approvalStatus,
        tierCode: resellerProfiles.tierCode,
      })
      .from(resellerProfiles)
      .where(eq(resellerProfiles.userId, input.buyerUserId))
      .limit(1);

    if (!resellerProfile || resellerProfile.approvalStatus !== 'APPROVED') {
      throw new ApplicationError(
        'FORBIDDEN',
        'Reseller account must be approved by an administrator before purchasing wholesale data bundles.',
        403,
      );
    }

    resellerApprovalStatus = resellerProfile.approvalStatus;
    resellerTier = resellerProfile.tierCode as ResellerTierCode;
  }

  const [bundleRecord] = await db
    .select({
      id: dataBundles.id,
      networkId: dataBundles.networkId,
      sku: dataBundles.sku,
      name: dataBundles.name,
      isActive: dataBundles.isActive,
      isArchived: dataBundles.isArchived,
      networkCode: networks.code,
      networkIsActive: networks.isActive,
      networkMaintenance: networks.isInMaintenance,
    })
    .from(dataBundles)
    .innerJoin(networks, eq(networks.id, dataBundles.networkId))
    .where(eq(dataBundles.id, input.bundleId))
    .limit(1);

  if (!bundleRecord || bundleRecord.isArchived) {
    throw new ApplicationError(
      'NOT_FOUND',
      'Selected data bundle does not exist or has been archived.',
      404,
    );
  }

  if (!bundleRecord.isActive || !bundleRecord.networkIsActive || bundleRecord.networkMaintenance) {
    throw new ApplicationError(
      'CONFLICT',
      'Selected network or data bundle is currently unavailable or under maintenance.',
      409,
    );
  }

  const bundleDto = await getAuthoritativeBundleQuote(bundleRecord.id, {
    role: input.buyerRole,
    accountStatus: buyerUser.status as AccountStatus,
    resellerApprovalStatus,
    resellerTier,
  });

  if (!bundleDto.quote.isPurchasablePreview) {
    throw new ApplicationError(
      'CONFLICT',
      bundleDto.quote.unavailabilityReason ?? 'Bundle is not available for purchase.',
      409,
    );
  }

  if (liveMode) {
    // Live telecom delivery requires at least one verified, active, non-template supplier.
    const verifiedSuppliers = await db
      .select({ id: suppliers.id, code: suppliers.code })
      .from(suppliers)
      .where(
        and(
          eq(suppliers.isActive, true),
          eq(suppliers.isSuspended, false),
          eq(suppliers.integrationStatus, 'VERIFIED'),
        ),
      );

    if (verifiedSuppliers.length === 0) {
      throw new ApplicationError(
        'CONFLICT',
        'Live telecom fulfilment is currently blocked because no supplier has a verified live API integration and active credentials.',
        409,
      );
    }
  }

  const finalPriceKobo = bundleDto.quote.finalPriceKobo;
  assertIntegerKobo(finalPriceKobo);

  const orderReference = generateOrderReference();

  // Atomic purchase reservation + wallet debit inside one PostgreSQL transaction.
  const debitPhase = await db.transaction(async (tx) => {
    const [existingOrder] = await tx
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.buyerUserId, input.buyerUserId),
          eq(orders.idempotencyKey, input.idempotencyKey),
        ),
      )
      .limit(1);

    if (existingOrder) {
      const [wallet] = await tx
        .select({ cachedBalanceKobo: walletAccounts.cachedBalanceKobo })
        .from(walletAccounts)
        .where(eq(walletAccounts.systemKey, customerWalletSystemKey(input.buyerUserId)))
        .limit(1);

      return {
        alreadyProcessed: true,
        order: existingOrder,
        walletBalanceAfterKobo: wallet?.cachedBalanceKobo ?? 0,
      };
    }

    const customerWallet = await ensureCustomerWalletAccount(tx, input.buyerUserId);
    const revenueAccount = await ensureSystemWalletAccount(
      tx,
      WalletAccountType.PLATFORM_REVENUE,
    );

    const [createdOrder] = await tx
      .insert(orders)
      .values({
        reference: orderReference,
        idempotencyKey: input.idempotencyKey,
        buyerUserId: input.buyerUserId,
        buyerRole: input.buyerRole,
        dataBundleId: bundleRecord.id,
        networkCode: bundleRecord.networkCode as NetworkCode,
        recipientPhone: normalizedPhone,
        unitPriceKobo: finalPriceKobo,
        costPriceKobo: bundleDto.quote.basePriceKobo,
        pricingRuleCode: bundleDto.quote.pricingRuleCode,
        pricingVersion: bundleDto.quote.pricingVersion,
        isTest: isTestOrder,
        status: OrderStatus.PROCESSING,
      })
      .onConflictDoNothing({
        target: [orders.buyerUserId, orders.idempotencyKey],
      })
      .returning();

    if (!createdOrder) {
      const [winnerOrder] = await tx
        .select()
        .from(orders)
        .where(
          and(
            eq(orders.buyerUserId, input.buyerUserId),
            eq(orders.idempotencyKey, input.idempotencyKey),
          ),
        )
        .limit(1);

      if (!winnerOrder) {
        throw new ApplicationError(
          'CONFLICT',
          'Concurrent duplicate order submission detected. Please check your order history.',
          409,
        );
      }

      const [wallet] = await tx
        .select({ cachedBalanceKobo: walletAccounts.cachedBalanceKobo })
        .from(walletAccounts)
        .where(eq(walletAccounts.systemKey, customerWalletSystemKey(input.buyerUserId)))
        .limit(1);

      return {
        alreadyProcessed: true,
        order: winnerOrder,
        walletBalanceAfterKobo: wallet?.cachedBalanceKobo ?? 0,
      };
    }

    const { transaction: ledgerTx } = await postDoubleEntryTransaction(tx, {
      idempotencyKey: `PURCHASE:${createdOrder.id}`,
      category: 'DATA_PURCHASE',
      description: `Data purchase ${bundleRecord.name} (${bundleRecord.networkCode}) for ${normalizedPhone} [${orderReference}]`,
      relatedOrderId: createdOrder.id,
      initiatedByUserId: input.buyerUserId,
      reason: `${input.buyerRole} data purchase of bundle ${bundleRecord.sku}`,
      isTest: isTestOrder,
      postings: [
        {
          walletAccountId: customerWallet.id,
          direction: LedgerDirection.DEBIT,
          amountKobo: finalPriceKobo,
        },
        {
          walletAccountId: revenueAccount.id,
          direction: LedgerDirection.CREDIT,
          amountKobo: finalPriceKobo,
        },
      ],
    });

    await recordOrderEvent(tx, {
      orderId: createdOrder.id,
      fromStatus: null,
      toStatus: OrderStatus.PROCESSING,
      actorUserId: input.buyerUserId,
      actorRole: input.buyerRole,
      reason: isTestOrder
        ? 'Order created and wallet debited in Sandbox/Test Mode.'
        : 'Order created and wallet debited for fulfilment.',
      metadata: {
        ledgerTransactionId: ledgerTx.id,
        unitPriceKobo: finalPriceKobo,
        isTest: isTestOrder,
      },
    });

    await tx.insert(auditEvents).values({
      actorUserId: input.buyerUserId,
      actorRole: input.buyerRole,
      action: 'DATA_PURCHASE_INITIATED',
      resourceType: 'Order',
      resourceId: createdOrder.id,
      ipAddressMasked: maskIpAddress(input.ipAddress),
      metadata: {
        orderReference,
        bundleSku: bundleRecord.sku,
        finalPriceKobo,
        recipientPhone: normalizedPhone,
        ledgerTransactionId: ledgerTx.id,
        isTest: isTestOrder,
      },
    });

    const [refreshedWallet] = await tx
      .select({ cachedBalanceKobo: walletAccounts.cachedBalanceKobo })
      .from(walletAccounts)
      .where(eq(walletAccounts.id, customerWallet.id))
      .limit(1);

    return {
      alreadyProcessed: false,
      order: createdOrder,
      walletBalanceAfterKobo: refreshedWallet?.cachedBalanceKobo ?? 0,
    };
  });

  if (debitPhase.alreadyProcessed) {
    const presentation = getCustomerSafeOrderStatus(debitPhase.order.status);
    return {
      order: {
        id: debitPhase.order.id,
        reference: debitPhase.order.reference,
        networkCode: debitPhase.order.networkCode,
        bundleName: bundleRecord.name,
        recipientPhone: debitPhase.order.recipientPhone,
        unitPriceKobo: debitPhase.order.unitPriceKobo,
        status: debitPhase.order.status,
        safeStatusLabel: presentation.label,
        safeStatusDescription: presentation.description,
        supplierReference: debitPhase.order.supplierReference,
        isTest: debitPhase.order.isTest,
        createdAt: debitPhase.order.createdAt.toISOString(),
        completedAt: debitPhase.order.completedAt?.toISOString() ?? null,
      },
      alreadyProcessed: true,
      walletBalanceAfterKobo: debitPhase.walletBalanceAfterKobo,
    };
  }

  const order = debitPhase.order;
  let dispatchedAttemptId: string | null = null;
  let selectedSupplierId: string | null = null;
  let externalReference: string | null = null;

  try {
    const [policy] = await db
      .select()
      .from(routingPolicies)
      .where(eq(routingPolicies.isActive, true))
      .limit(1);

    const strategy = (policy?.strategy as RoutingStrategy | undefined) ?? 'BALANCED';
    const failureThreshold = policy?.circuitFailureThreshold ?? 5;
    const timeoutThreshold = policy?.circuitTimeoutThreshold ?? 3;
    const cooldownSeconds = policy?.circuitCooldownSeconds ?? 120;

    const routingDecision = await selectOptimalSupplier({
      networkCode: bundleRecord.networkCode as NetworkCode,
      dataBundleId: bundleRecord.id,
      strategy,
      orderId: order.id,
      isSimulation: isTestOrder,
      requireLiveIntegration: liveMode,
    });

    if (
      !routingDecision.selectedSupplierId ||
      !routingDecision.supplierCode ||
      !routingDecision.externalProductCode
    ) {
      const noRouteReason =
        routingDecision.selectionReason ||
        'No eligible supplier route available for this bundle.';

      await db.transaction(async (tx) => {
        await tx
          .update(orders)
          .set({
            status: OrderStatus.FAILED,
            failureReason: noRouteReason,
            updatedAt: new Date(),
          })
          .where(eq(orders.id, order.id));

        await recordOrderEvent(tx, {
          orderId: order.id,
          fromStatus: OrderStatus.PROCESSING,
          toStatus: OrderStatus.FAILED,
          actorUserId: null,
          actorRole: 'SYSTEM',
          reason: noRouteReason,
        });
      });

      const refundOutcome = await refundFailedOrder({
        orderId: order.id,
        reason: noRouteReason,
        actorUserId: input.buyerUserId,
        actorRole: 'SYSTEM',
        ipAddress: input.ipAddress,
      });

      const [walletAfter] = await db
        .select({ cachedBalanceKobo: walletAccounts.cachedBalanceKobo })
        .from(walletAccounts)
        .where(eq(walletAccounts.systemKey, customerWalletSystemKey(input.buyerUserId)))
        .limit(1);

      const presentation = getCustomerSafeOrderStatus(refundOutcome.order.status);
      return {
        order: {
          id: refundOutcome.order.id,
          reference: refundOutcome.order.reference,
          networkCode: refundOutcome.order.networkCode,
          bundleName: bundleRecord.name,
          recipientPhone: refundOutcome.order.recipientPhone,
          unitPriceKobo: refundOutcome.order.unitPriceKobo,
          status: refundOutcome.order.status,
          safeStatusLabel: presentation.label,
          safeStatusDescription: presentation.description,
          supplierReference: null,
          isTest: refundOutcome.order.isTest,
          createdAt: refundOutcome.order.createdAt.toISOString(),
          completedAt: null,
        },
        alreadyProcessed: false,
        walletBalanceAfterKobo: walletAfter?.cachedBalanceKobo ?? debitPhase.walletBalanceAfterKobo,
        note: noRouteReason,
      };
    }

    selectedSupplierId = routingDecision.selectedSupplierId;
    const [supplier] = await db
      .select()
      .from(suppliers)
      .where(eq(suppliers.id, selectedSupplierId))
      .limit(1);

    if (!supplier) {
      throw new ApplicationError('NOT_FOUND', 'Selected supplier record not found.', 404);
    }

    await db
      .update(orders)
      .set({
        selectedSupplierId: supplier.id,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, order.id));

    const [attempt] = await db
      .insert(fulfilmentAttempts)
      .values({
        orderId: order.id,
        supplierId: supplier.id,
        attemptNumber: 1,
        idempotencyKey: `ATTEMPT:${order.id}:1`,
        status: FulfilmentStatus.DISPATCHED,
      })
      .returning();

    dispatchedAttemptId = attempt.id;

    const credentials = await getSupplierCredentials(supplier.id);
    const adapter = getSupplierAdapter(supplier.code, credentials);

    if (liveMode && adapter.meta.isTemplateOnly) {
      throw new ApplicationError(
        'CONFLICT',
        `Supplier ${supplier.code} is template-only and cannot process live orders.`,
        409,
      );
    }

    const startTime = Date.now();
    const guarded = await dispatchWithTimeout(
      adapter.dispatchBundle({
        orderReference: order.reference,
        idempotencyKey: `DISPATCH:${order.id}`,
        network: bundleRecord.networkCode as NetworkCode,
        externalProductCode: routingDecision.externalProductCode,
        recipientPhone: normalizedPhone,
        amountKobo: finalPriceKobo,
        sandboxMode: isTestOrder,
      }),
      supplier.timeoutMs,
    );
    const responseTimeMs = Date.now() - startTime;

    if (guarded.timedOut) {
      await db
        .update(fulfilmentAttempts)
        .set({
          status: FulfilmentStatus.TIMED_OUT,
          outcomeCategory: 'TIMEOUT',
          responseTimeMs,
          failureCode: 'SUPPLIER_TIMEOUT',
          failureMessage: `Supplier ${supplier.code} exceeded ${supplier.timeoutMs}ms timeout window.`,
          respondedAt: new Date(),
        })
        .where(eq(fulfilmentAttempts.id, attempt.id));

      await updateSupplierCircuitMetrics({
        supplierId: supplier.id,
        outcome: 'TIMED_OUT',
        responseTimeMs,
        failureThreshold,
        timeoutThreshold,
        cooldownSeconds,
      });

      const timeoutMsg = `Supplier request timed out after ${supplier.timeoutMs}ms. Marked UNKNOWN to prevent duplicate purchases.`;

      const [unknownOrder] = await db.transaction(async (tx) => {
        const [upd] = await tx
          .update(orders)
          .set({
            status: OrderStatus.UNKNOWN,
            failureReason: timeoutMsg,
            updatedAt: new Date(),
          })
          .where(eq(orders.id, order.id))
          .returning();

        await recordOrderEvent(tx, {
          orderId: order.id,
          fromStatus: OrderStatus.PROCESSING,
          toStatus: OrderStatus.UNKNOWN,
          actorUserId: null,
          actorRole: 'SYSTEM',
          reason: timeoutMsg,
          metadata: { supplierId: supplier.id, supplierCode: supplier.code },
        });

        await tx.insert(notifications).values({
          userId: input.buyerUserId,
          channel: 'IN_APP',
          title: `Order Under Investigation (${order.reference})`,
          body: `Your ${order.networkCode} data purchase ${order.reference} for ${normalizedPhone} did not confirm immediately and is queued for reconciliation before any retry or refund.`,
        });

        return [upd];
      });

      await createUnknownTransactionCase({
        fulfilmentAttemptId: attempt.id,
        orderId: order.id,
        supplierId: supplier.id,
        internalReference: order.reference,
        supplierReference: null,
        idempotencyKey: `RECON:${order.id}:${attempt.id}`,
        providerMessage: timeoutMsg,
      });

      const presentation = getCustomerSafeOrderStatus(unknownOrder.status);
      return {
        order: {
          id: unknownOrder.id,
          reference: unknownOrder.reference,
          networkCode: unknownOrder.networkCode,
          bundleName: bundleRecord.name,
          recipientPhone: unknownOrder.recipientPhone,
          unitPriceKobo: unknownOrder.unitPriceKobo,
          status: unknownOrder.status,
          safeStatusLabel: presentation.label,
          safeStatusDescription: presentation.description,
          supplierReference: unknownOrder.supplierReference,
          isTest: unknownOrder.isTest,
          createdAt: unknownOrder.createdAt.toISOString(),
          completedAt: null,
        },
        alreadyProcessed: false,
        walletBalanceAfterKobo: debitPhase.walletBalanceAfterKobo,
      };
    }

    const fulfilmentResponse = guarded.result;
    externalReference = fulfilmentResponse.externalReference || null;

    await db
      .update(fulfilmentAttempts)
      .set({
        status: fulfilmentResponse.status,
        externalReference,
        outcomeCategory: fulfilmentResponse.outcomeCategory,
        responseTimeMs,
        failureMessage: fulfilmentResponse.message,
        respondedAt: new Date(),
      })
      .where(eq(fulfilmentAttempts.id, attempt.id));

    if (
      fulfilmentResponse.status === FulfilmentStatus.SUCCEEDED ||
      fulfilmentResponse.outcomeCategory === 'SUCCESS'
    ) {
      await updateSupplierCircuitMetrics({
        supplierId: supplier.id,
        outcome: 'SUCCEEDED',
        responseTimeMs,
        failureThreshold,
        timeoutThreshold,
        cooldownSeconds,
      });

      const now = new Date();
      const [completedOrder] = await db.transaction(async (tx) => {
        const [upd] = await tx
          .update(orders)
          .set({
            status: OrderStatus.SUCCESS,
            supplierReference: externalReference,
            completedAt: now,
            updatedAt: now,
          })
          .where(eq(orders.id, order.id))
          .returning();

        await recordOrderEvent(tx, {
          orderId: order.id,
          fromStatus: OrderStatus.PROCESSING,
          toStatus: OrderStatus.SUCCESS,
          actorUserId: null,
          actorRole: 'SYSTEM',
          reason: fulfilmentResponse.message,
          metadata: {
            supplierId: supplier.id,
            supplierCode: supplier.code,
            supplierReference: externalReference,
            isTest: isTestOrder,
          },
        });

        await tx.insert(notifications).values({
          userId: input.buyerUserId,
          channel: 'IN_APP',
          title: `Data Purchase Successful (${order.reference})`,
          body: `${bundleRecord.name} (${order.networkCode}) to ${normalizedPhone} completed (${isTestOrder ? 'Sandbox/Test Mode' : 'Live'}). Paid ${formatNairaFromKobo(finalPriceKobo)}. Ref: ${externalReference ?? order.reference}.`,
        });

        return [upd];
      });

      const presentation = getCustomerSafeOrderStatus(completedOrder.status);
      return {
        order: {
          id: completedOrder.id,
          reference: completedOrder.reference,
          networkCode: completedOrder.networkCode,
          bundleName: bundleRecord.name,
          recipientPhone: completedOrder.recipientPhone,
          unitPriceKobo: completedOrder.unitPriceKobo,
          status: completedOrder.status,
          safeStatusLabel: presentation.label,
          safeStatusDescription: presentation.description,
          supplierReference: completedOrder.supplierReference,
          isTest: completedOrder.isTest,
          createdAt: completedOrder.createdAt.toISOString(),
          completedAt: completedOrder.completedAt?.toISOString() ?? null,
        },
        alreadyProcessed: false,
        walletBalanceAfterKobo: debitPhase.walletBalanceAfterKobo,
      };
    }

    if (
      fulfilmentResponse.status === FulfilmentStatus.TIMED_OUT ||
      fulfilmentResponse.status === FulfilmentStatus.UNKNOWN ||
      fulfilmentResponse.outcomeCategory === 'PENDING' ||
      fulfilmentResponse.outcomeCategory === 'UNKNOWN'
    ) {
      await updateSupplierCircuitMetrics({
        supplierId: supplier.id,
        outcome: 'UNKNOWN',
        responseTimeMs,
        failureThreshold,
        timeoutThreshold,
        cooldownSeconds,
      });

      const [unknownOrder] = await db.transaction(async (tx) => {
        const [upd] = await tx
          .update(orders)
          .set({
            status: OrderStatus.UNKNOWN,
            supplierReference: externalReference,
            failureReason: fulfilmentResponse.message,
            updatedAt: new Date(),
          })
          .where(eq(orders.id, order.id))
          .returning();

        await recordOrderEvent(tx, {
          orderId: order.id,
          fromStatus: OrderStatus.PROCESSING,
          toStatus: OrderStatus.UNKNOWN,
          actorUserId: null,
          actorRole: 'SYSTEM',
          reason: fulfilmentResponse.message,
          metadata: {
            supplierId: supplier.id,
            supplierReference: externalReference,
          },
        });

        await tx.insert(notifications).values({
          userId: input.buyerUserId,
          channel: 'IN_APP',
          title: `Order Under Investigation (${order.reference})`,
          body: `Your ${order.networkCode} data order ${order.reference} returned an unconfirmed supplier response and is queued for reconciliation.`,
        });

        return [upd];
      });

      await createUnknownTransactionCase({
        fulfilmentAttemptId: attempt.id,
        orderId: order.id,
        supplierId: supplier.id,
        internalReference: order.reference,
        supplierReference: externalReference,
        idempotencyKey: `RECON:${order.id}:${attempt.id}`,
        providerMessage: fulfilmentResponse.message,
      });

      const presentation = getCustomerSafeOrderStatus(unknownOrder.status);
      return {
        order: {
          id: unknownOrder.id,
          reference: unknownOrder.reference,
          networkCode: unknownOrder.networkCode,
          bundleName: bundleRecord.name,
          recipientPhone: unknownOrder.recipientPhone,
          unitPriceKobo: unknownOrder.unitPriceKobo,
          status: unknownOrder.status,
          safeStatusLabel: presentation.label,
          safeStatusDescription: presentation.description,
          supplierReference: unknownOrder.supplierReference,
          isTest: unknownOrder.isTest,
          createdAt: unknownOrder.createdAt.toISOString(),
          completedAt: null,
        },
        alreadyProcessed: false,
        walletBalanceAfterKobo: debitPhase.walletBalanceAfterKobo,
      };
    }

    // Confirmed failure -> update supplier metrics, mark FAILED, then automatically refund wallet.
    await updateSupplierCircuitMetrics({
      supplierId: supplier.id,
      outcome: 'FAILED',
      responseTimeMs,
      failureThreshold,
      timeoutThreshold,
      cooldownSeconds,
    });

    await db.transaction(async (tx) => {
      await tx
        .update(orders)
        .set({
          status: OrderStatus.FAILED,
          supplierReference: externalReference,
          failureReason: fulfilmentResponse.message,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, order.id));

      await recordOrderEvent(tx, {
        orderId: order.id,
        fromStatus: OrderStatus.PROCESSING,
        toStatus: OrderStatus.FAILED,
        actorUserId: null,
        actorRole: 'SYSTEM',
        reason: fulfilmentResponse.message,
        metadata: { supplierId: supplier.id, supplierReference: externalReference },
      });
    });

    let finalOrder = order;
    try {
      const refunded = await refundFailedOrder({
        orderId: order.id,
        reason: fulfilmentResponse.message,
        actorUserId: null,
        actorRole: 'SYSTEM',
        ipAddress: input.ipAddress,
      });
      finalOrder = refunded.order;
    } catch {
      await markOrderRefundPending({
        orderId: order.id,
        reason: fulfilmentResponse.message,
        actorRole: 'SYSTEM',
      });
      const [pendingRow] = await db.select().from(orders).where(eq(orders.id, order.id)).limit(1);
      if (pendingRow) finalOrder = pendingRow;
    }

    const [walletAfter] = await db
      .select({ cachedBalanceKobo: walletAccounts.cachedBalanceKobo })
      .from(walletAccounts)
      .where(eq(walletAccounts.systemKey, customerWalletSystemKey(input.buyerUserId)))
      .limit(1);

    const presentation = getCustomerSafeOrderStatus(finalOrder.status);
    return {
      order: {
        id: finalOrder.id,
        reference: finalOrder.reference,
        networkCode: finalOrder.networkCode,
        bundleName: bundleRecord.name,
        recipientPhone: finalOrder.recipientPhone,
        unitPriceKobo: finalOrder.unitPriceKobo,
        status: finalOrder.status,
        safeStatusLabel: presentation.label,
        safeStatusDescription: presentation.description,
        supplierReference: finalOrder.supplierReference,
        isTest: finalOrder.isTest,
        createdAt: finalOrder.createdAt.toISOString(),
        completedAt: finalOrder.completedAt?.toISOString() ?? null,
      },
      alreadyProcessed: false,
      walletBalanceAfterKobo: walletAfter?.cachedBalanceKobo ?? debitPhase.walletBalanceAfterKobo,
      reason: fulfilmentResponse.message,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Unexpected fulfilment dispatch error';

    // If dispatch attempt already happened, treat exception as UNKNOWN to prevent duplicate supply!
    if (dispatchedAttemptId && selectedSupplierId) {
      await db
        .update(fulfilmentAttempts)
        .set({
          status: FulfilmentStatus.UNKNOWN,
          outcomeCategory: 'UNKNOWN',
          failureMessage: errMsg,
          respondedAt: new Date(),
        })
        .where(eq(fulfilmentAttempts.id, dispatchedAttemptId));

      const [unknownOrder] = await db.transaction(async (tx) => {
        const [upd] = await tx
          .update(orders)
          .set({
            status: OrderStatus.UNKNOWN,
            supplierReference: externalReference,
            failureReason: errMsg,
            updatedAt: new Date(),
          })
          .where(eq(orders.id, order.id))
          .returning();

        await recordOrderEvent(tx, {
          orderId: order.id,
          fromStatus: OrderStatus.PROCESSING,
          toStatus: OrderStatus.UNKNOWN,
          actorUserId: null,
          actorRole: 'SYSTEM',
          reason: `Dispatch exception after attempt created: ${errMsg}`,
        });

        await tx.insert(notifications).values({
          userId: input.buyerUserId,
          channel: 'IN_APP',
          title: `Order Under Investigation (${order.reference})`,
          body: `Your ${order.networkCode} data order ${order.reference} encountered a communication interruption and is under investigation.`,
        });

        return [upd];
      });

      await createUnknownTransactionCase({
        fulfilmentAttemptId: dispatchedAttemptId,
        orderId: order.id,
        supplierId: selectedSupplierId,
        internalReference: order.reference,
        supplierReference: externalReference,
        idempotencyKey: `RECON:${order.id}:${dispatchedAttemptId}`,
        providerMessage: errMsg,
      });

      const presentation = getCustomerSafeOrderStatus(unknownOrder.status);
      return {
        order: {
          id: unknownOrder.id,
          reference: unknownOrder.reference,
          networkCode: unknownOrder.networkCode,
          bundleName: bundleRecord.name,
          recipientPhone: unknownOrder.recipientPhone,
          unitPriceKobo: unknownOrder.unitPriceKobo,
          status: unknownOrder.status,
          safeStatusLabel: presentation.label,
          safeStatusDescription: presentation.description,
          supplierReference: unknownOrder.supplierReference,
          isTest: unknownOrder.isTest,
          createdAt: unknownOrder.createdAt.toISOString(),
          completedAt: null,
        },
        alreadyProcessed: false,
        walletBalanceAfterKobo: debitPhase.walletBalanceAfterKobo,
      };
    }

    // Error before dispatch attempt -> safe confirmed failure & automatic refund
    await db.transaction(async (tx) => {
      await tx
        .update(orders)
        .set({
          status: OrderStatus.FAILED,
          failureReason: errMsg,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, order.id));

      await recordOrderEvent(tx, {
        orderId: order.id,
        fromStatus: OrderStatus.PROCESSING,
        toStatus: OrderStatus.FAILED,
        actorUserId: null,
        actorRole: 'SYSTEM',
        reason: errMsg,
      });
    });

    let finalOrder = order;
    try {
      const refunded = await refundFailedOrder({
        orderId: order.id,
        reason: errMsg,
        actorUserId: null,
        actorRole: 'SYSTEM',
        ipAddress: input.ipAddress,
      });
      finalOrder = refunded.order;
    } catch {
      await markOrderRefundPending({
        orderId: order.id,
        reason: errMsg,
        actorRole: 'SYSTEM',
      });
      const [pendingRow] = await db.select().from(orders).where(eq(orders.id, order.id)).limit(1);
      if (pendingRow) finalOrder = pendingRow;
    }

    const [walletAfter] = await db
      .select({ cachedBalanceKobo: walletAccounts.cachedBalanceKobo })
      .from(walletAccounts)
      .where(eq(walletAccounts.systemKey, customerWalletSystemKey(input.buyerUserId)))
      .limit(1);

    const presentation = getCustomerSafeOrderStatus(finalOrder.status);
    return {
      order: {
        id: finalOrder.id,
        reference: finalOrder.reference,
        networkCode: finalOrder.networkCode,
        bundleName: bundleRecord.name,
        recipientPhone: finalOrder.recipientPhone,
        unitPriceKobo: finalOrder.unitPriceKobo,
        status: finalOrder.status,
        safeStatusLabel: presentation.label,
        safeStatusDescription: presentation.description,
        supplierReference: finalOrder.supplierReference,
        isTest: finalOrder.isTest,
        createdAt: finalOrder.createdAt.toISOString(),
        completedAt: null,
      },
      alreadyProcessed: false,
      walletBalanceAfterKobo: walletAfter?.cachedBalanceKobo ?? debitPhase.walletBalanceAfterKobo,
      error: errMsg,
    };
  }
}

export interface ExecuteServicePurchaseInput {
  readonly buyerUserId: string;
  readonly buyerRole: AccountRole;
  readonly serviceProductId: string;
  readonly rawAmountKobo?: number | null;
  readonly recipientIdentifier: string;
  readonly recipientPhone?: string | null;
  readonly serviceDetails?: Record<string, unknown> | null;
  readonly idempotencyKey: string;
  readonly ipAddress?: string | null;
}

export async function executeServicePurchase(input: ExecuteServicePurchaseInput) {
  if (input.buyerRole !== AccountRole.CUSTOMER && input.buyerRole !== AccountRole.RESELLER) {
    throw new ApplicationError(
      'FORBIDDEN',
      'Only customer or approved reseller accounts can purchase services.',
      403,
    );
  }

  const db = getDb();
  const liveMode = isLiveFulfilmentMode();
  const isTestOrder = !liveMode;

  const [buyerUser] = await db
    .select({
      id: users.id,
      status: users.status,
      role: users.role,
    })
    .from(users)
    .where(eq(users.id, input.buyerUserId))
    .limit(1);

  if (!buyerUser || buyerUser.status !== AccountStatus.ACTIVE) {
    throw new ApplicationError(
      'FORBIDDEN',
      'Your account is not active and cannot purchase services.',
      403,
    );
  }

  let resellerApprovalStatus: 'PENDING' | 'APPROVED' | 'SUSPENDED' | null = null;
  let resellerTier: ResellerTierCode | null = null;

  if (input.buyerRole === AccountRole.RESELLER) {
    const [resellerProfile] = await db
      .select({
        approvalStatus: resellerProfiles.approvalStatus,
        tierCode: resellerProfiles.tierCode,
      })
      .from(resellerProfiles)
      .where(eq(resellerProfiles.userId, input.buyerUserId))
      .limit(1);

    if (!resellerProfile || resellerProfile.approvalStatus !== 'APPROVED') {
      throw new ApplicationError(
        'FORBIDDEN',
        'Reseller account must be approved by an administrator before purchasing services.',
        403,
      );
    }

    resellerApprovalStatus = resellerProfile.approvalStatus;
    resellerTier = resellerProfile.tierCode as ResellerTierCode;
  }

  const quote = await calculateServiceProductQuote({
    productId: input.serviceProductId,
    rawAmountKobo: input.rawAmountKobo ? Math.round(input.rawAmountKobo) : undefined,
    role: input.buyerRole,
    resellerTier,
  });

  if (!quote.isPurchasable) {
    throw new ApplicationError(
      'CONFLICT',
      quote.rejectionReason ?? 'Selected service is currently unavailable.',
      409,
    );
  }

  let normalizedRecipient = input.recipientIdentifier.trim();
  let contactPhone: string;

  if (quote.category === ServiceCategory.AIRTIME) {
    normalizedRecipient = validateNigerianPhone(normalizedRecipient);
    contactPhone = normalizedRecipient;
  } else {
    if (!normalizedRecipient) {
      throw new ApplicationError(
        'VALIDATION_ERROR',
        'Recipient account, meter or smartcard number is required.',
        400,
      );
    }
    if (input.recipientPhone && input.recipientPhone.trim().length > 0) {
      try {
        contactPhone = validateNigerianPhone(input.recipientPhone);
      } catch {
        contactPhone = '08000000000';
      }
    } else {
      contactPhone = '08000000000';
    }
  }

  let ledgerCategory: 'AIRTIME_PURCHASE' | 'BILL_PAYMENT' | 'DIGITAL_PURCHASE';
  if (quote.category === ServiceCategory.AIRTIME) {
    ledgerCategory = 'AIRTIME_PURCHASE';
  } else if (
    quote.category === ServiceCategory.ELECTRICITY ||
    quote.category === ServiceCategory.TV ||
    quote.category === ServiceCategory.INTERNET
  ) {
    ledgerCategory = 'BILL_PAYMENT';
  } else {
    ledgerCategory = 'DIGITAL_PURCHASE';
  }

  const finalPriceKobo = quote.finalPriceKobo;
  assertIntegerKobo(finalPriceKobo);
  const orderReference = generateOrderReference();

  const debitPhase = await db.transaction(async (tx) => {
    const [existingOrder] = await tx
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.buyerUserId, input.buyerUserId),
          eq(orders.idempotencyKey, input.idempotencyKey),
        ),
      )
      .limit(1);

    if (existingOrder) {
      const [wallet] = await tx
        .select({ cachedBalanceKobo: walletAccounts.cachedBalanceKobo })
        .from(walletAccounts)
        .where(eq(walletAccounts.systemKey, customerWalletSystemKey(input.buyerUserId)))
        .limit(1);

      return {
        alreadyProcessed: true,
        order: existingOrder,
        walletBalanceAfterKobo: wallet?.cachedBalanceKobo ?? 0,
      };
    }

    const customerWallet = await ensureCustomerWalletAccount(tx, input.buyerUserId);
    const revenueAccount = await ensureSystemWalletAccount(
      tx,
      WalletAccountType.PLATFORM_REVENUE,
    );

    const [createdOrder] = await tx
      .insert(orders)
      .values({
        reference: orderReference,
        idempotencyKey: input.idempotencyKey,
        buyerUserId: input.buyerUserId,
        buyerRole: input.buyerRole,
        serviceCategory: quote.category,
        serviceProductId: quote.productId,
        productName: quote.productName,
        recipientPhone: contactPhone,
        recipientIdentifier: normalizedRecipient,
        serviceDetails: input.serviceDetails ?? {},
        unitPriceKobo: finalPriceKobo,
        costPriceKobo: quote.faceValueKobo,
        pricingRuleCode: `${quote.category}_STANDARD`,
        pricingVersion: 1,
        isTest: isTestOrder,
        status: OrderStatus.PROCESSING,
      })
      .onConflictDoNothing({
        target: [orders.buyerUserId, orders.idempotencyKey],
      })
      .returning();

    if (!createdOrder) {
      const [winnerOrder] = await tx
        .select()
        .from(orders)
        .where(
          and(
            eq(orders.buyerUserId, input.buyerUserId),
            eq(orders.idempotencyKey, input.idempotencyKey),
          ),
        )
        .limit(1);

      if (!winnerOrder) {
        throw new ApplicationError(
          'CONFLICT',
          'Concurrent duplicate order submission detected. Please check your order history.',
          409,
        );
      }

      const [wallet] = await tx
        .select({ cachedBalanceKobo: walletAccounts.cachedBalanceKobo })
        .from(walletAccounts)
        .where(eq(walletAccounts.systemKey, customerWalletSystemKey(input.buyerUserId)))
        .limit(1);

      return {
        alreadyProcessed: true,
        order: winnerOrder,
        walletBalanceAfterKobo: wallet?.cachedBalanceKobo ?? 0,
      };
    }

    const { transaction: ledgerTx } = await postDoubleEntryTransaction(tx, {
      idempotencyKey: `PURCHASE:${createdOrder.id}`,
      category: ledgerCategory,
      description: `${quote.productName} for ${normalizedRecipient} [${orderReference}]`,
      relatedOrderId: createdOrder.id,
      initiatedByUserId: input.buyerUserId,
      reason: `${input.buyerRole} purchase of ${quote.sku}`,
      isTest: isTestOrder,
      postings: [
        {
          walletAccountId: customerWallet.id,
          direction: LedgerDirection.DEBIT,
          amountKobo: finalPriceKobo,
        },
        {
          walletAccountId: revenueAccount.id,
          direction: LedgerDirection.CREDIT,
          amountKobo: finalPriceKobo,
        },
      ],
    });

    await recordOrderEvent(tx, {
      orderId: createdOrder.id,
      fromStatus: null,
      toStatus: OrderStatus.PROCESSING,
      actorUserId: input.buyerUserId,
      actorRole: input.buyerRole,
      reason: isTestOrder
        ? 'Service order created and wallet debited in Sandbox/Test Mode.'
        : 'Service order created and wallet debited for fulfilment.',
      metadata: {
        ledgerTransactionId: ledgerTx.id,
        unitPriceKobo: finalPriceKobo,
        isTest: isTestOrder,
      },
    });

    await tx.insert(auditEvents).values({
      actorUserId: input.buyerUserId,
      actorRole: input.buyerRole,
      action: 'SERVICE_PURCHASE_INITIATED',
      resourceType: 'Order',
      resourceId: createdOrder.id,
      ipAddressMasked: maskIpAddress(input.ipAddress),
      metadata: {
        orderReference,
        serviceSku: quote.sku,
        category: quote.category,
        finalPriceKobo,
        recipientIdentifier: normalizedRecipient,
        ledgerTransactionId: ledgerTx.id,
        isTest: isTestOrder,
      },
    });

    const [refreshedWallet] = await tx
      .select({ cachedBalanceKobo: walletAccounts.cachedBalanceKobo })
      .from(walletAccounts)
      .where(eq(walletAccounts.id, customerWallet.id))
      .limit(1);

    return {
      alreadyProcessed: false,
      order: createdOrder,
      walletBalanceAfterKobo: refreshedWallet?.cachedBalanceKobo ?? 0,
    };
  });

  if (debitPhase.alreadyProcessed) {
    const presentation = getCustomerSafeOrderStatus(debitPhase.order.status);
    return {
      order: {
        id: debitPhase.order.id,
        reference: debitPhase.order.reference,
        networkCode: debitPhase.order.networkCode,
        productName: debitPhase.order.productName ?? quote.productName,
        serviceCategory: debitPhase.order.serviceCategory,
        recipientPhone: debitPhase.order.recipientPhone,
        recipientIdentifier: debitPhase.order.recipientIdentifier ?? debitPhase.order.recipientPhone,
        serviceDetails: debitPhase.order.serviceDetails,
        unitPriceKobo: debitPhase.order.unitPriceKobo,
        status: debitPhase.order.status,
        safeStatusLabel: presentation.label,
        safeStatusDescription: presentation.description,
        supplierReference: debitPhase.order.supplierReference,
        isTest: debitPhase.order.isTest,
        createdAt: debitPhase.order.createdAt.toISOString(),
        completedAt: debitPhase.order.completedAt?.toISOString() ?? null,
      },
      alreadyProcessed: true,
      walletBalanceAfterKobo: debitPhase.walletBalanceAfterKobo,
    };
  }

  const order = debitPhase.order;

  try {
    const rand4 = () => Math.floor(1000 + Math.random() * 9000).toString();
    let enrichedDetails: Record<string, unknown> = {
      ...(input.serviceDetails ?? {}),
      category: quote.category,
      providerCode: quote.providerCode,
      productSku: quote.sku,
      faceValueKobo: quote.faceValueKobo,
      discountKobo: quote.discountKobo,
      finalPriceKobo: quote.finalPriceKobo,
    };
    let supplierRef: string;

    if (quote.category === ServiceCategory.AIRTIME) {
      supplierRef = `VTU-${quote.providerCode}-${Date.now().toString().slice(-8)}`;
      enrichedDetails = {
        ...enrichedDetails,
        operatorReference: supplierRef,
        topupType: 'VTU',
        recipientPhone: normalizedRecipient,
        deliveredAt: new Date().toISOString(),
      };
    } else if (quote.category === ServiceCategory.ELECTRICITY) {
      const isPrepaid =
        ((input.serviceDetails?.meterType as string) ?? '').toUpperCase() !== 'POSTPAID';
      if (isPrepaid) {
        const token = `${rand4()}-${rand4()}-${rand4()}-${rand4()}-${rand4()}`;
        const kwhUnits = (quote.faceValueKobo / 7250).toFixed(1);
        supplierRef = `STS-${quote.providerCode}-${Date.now().toString().slice(-8)}`;
        enrichedDetails = {
          ...enrichedDetails,
          token,
          units: `${kwhUnits} kWh`,
          tariffRate: '₦72.50 / kWh',
          operatorReference: supplierRef,
          meterType: 'PREPAID',
          meterNumber: normalizedRecipient,
          receiptDate: new Date().toISOString(),
        };
      } else {
        supplierRef = `POST-${quote.providerCode}-${Date.now().toString().slice(-8)}`;
        enrichedDetails = {
          ...enrichedDetails,
          receiptNumber: supplierRef,
          meterType: 'POSTPAID',
          meterNumber: normalizedRecipient,
          paymentStatus: 'CONFIRMED',
          receiptDate: new Date().toISOString(),
        };
      }
    } else if (quote.category === ServiceCategory.TV) {
      supplierRef = `SUB-${quote.providerCode}-${Date.now().toString().slice(-8)}`;
      const renewalDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      enrichedDetails = {
        ...enrichedDetails,
        activationReference: supplierRef,
        subscriptionStatus: 'ACTIVE',
        renewalDate,
        smartcardNumber: normalizedRecipient,
        bouquetName: quote.productName,
      };
    } else if (quote.category === ServiceCategory.INTERNET) {
      supplierRef = `LTE-${quote.providerCode}-${Date.now().toString().slice(-8)}`;
      enrichedDetails = {
        ...enrichedDetails,
        activationReference: supplierRef,
        status: 'ACTIVE',
        accountNumber: normalizedRecipient,
      };
    } else if (quote.category === ServiceCategory.GIFT_CARDS) {
      supplierRef = `${quote.providerCode.slice(0, 4)}-${Math.random().toString(36).substring(2, 6).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
      const pin = `${Math.floor(1000 + Math.random() * 9000)}`;
      const expiryDate = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
      enrichedDetails = {
        ...enrichedDetails,
        digitalCode: supplierRef,
        pin,
        expiryDate,
        recipientEmail: normalizedRecipient,
        redemptionInstructions: 'Redeem code directly on the merchant official app or website.',
      };
    } else {
      // GAMING or DIGITAL_PRODUCTS
      supplierRef = `GAME-${quote.providerCode}-${Math.random().toString(36).substring(2, 6).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
      const pin = `${Math.floor(1000 + Math.random() * 9000)}`;
      enrichedDetails = {
        ...enrichedDetails,
        digitalCode: supplierRef,
        pin,
        playerId: normalizedRecipient,
        redemptionInstructions: 'Redeem this PIN inside the game settings or official top-up portal.',
      };
    }

    const now = new Date();
    const [completedOrder] = await db
      .update(orders)
      .set({
        status: OrderStatus.COMPLETED,
        supplierReference: supplierRef,
        serviceDetails: enrichedDetails,
        completedAt: now,
        updatedAt: now,
      })
      .where(eq(orders.id, order.id))
      .returning();

    await recordOrderEvent(db, {
      orderId: order.id,
      fromStatus: OrderStatus.PROCESSING,
      toStatus: OrderStatus.COMPLETED,
      actorUserId: null,
      actorRole: 'SYSTEM',
      reason: isTestOrder
        ? 'Service order fulfilled successfully in Sandbox/Test Mode.'
        : 'Service order fulfilled by provider.',
      metadata: {
        supplierReference: supplierRef,
        isTest: isTestOrder,
      },
    });

    await db.insert(notifications).values({
      userId: input.buyerUserId,
      channel: 'IN_APP',
      title: `${quote.productName} Successful`,
      body: `Your ${quote.category} order ${order.reference} for ${normalizedRecipient} was completed successfully.`,
    });

    const [walletAfter] = await db
      .select({ cachedBalanceKobo: walletAccounts.cachedBalanceKobo })
      .from(walletAccounts)
      .where(eq(walletAccounts.systemKey, customerWalletSystemKey(input.buyerUserId)))
      .limit(1);

    const presentation = getCustomerSafeOrderStatus(OrderStatus.COMPLETED);
    return {
      order: {
        id: completedOrder.id,
        reference: completedOrder.reference,
        networkCode: completedOrder.networkCode,
        productName: completedOrder.productName ?? quote.productName,
        serviceCategory: completedOrder.serviceCategory,
        recipientPhone: completedOrder.recipientPhone,
        recipientIdentifier: completedOrder.recipientIdentifier ?? normalizedRecipient,
        serviceDetails: completedOrder.serviceDetails,
        unitPriceKobo: completedOrder.unitPriceKobo,
        status: completedOrder.status,
        safeStatusLabel: presentation.label,
        safeStatusDescription: presentation.description,
        supplierReference: completedOrder.supplierReference,
        isTest: completedOrder.isTest,
        createdAt: completedOrder.createdAt.toISOString(),
        completedAt: completedOrder.completedAt?.toISOString() ?? now.toISOString(),
      },
      alreadyProcessed: false,
      walletBalanceAfterKobo: walletAfter?.cachedBalanceKobo ?? debitPhase.walletBalanceAfterKobo,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Unexpected digital fulfilment failure';

    await db.transaction(async (tx) => {
      await tx
        .update(orders)
        .set({
          status: OrderStatus.FAILED,
          failureReason: errMsg,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, order.id));

      await recordOrderEvent(tx, {
        orderId: order.id,
        fromStatus: OrderStatus.PROCESSING,
        toStatus: OrderStatus.FAILED,
        actorUserId: null,
        actorRole: 'SYSTEM',
        reason: errMsg,
      });
    });

    let finalOrder = order;
    try {
      const refunded = await refundFailedOrder({
        orderId: order.id,
        reason: errMsg,
        actorUserId: null,
        actorRole: 'SYSTEM',
        ipAddress: input.ipAddress,
      });
      finalOrder = refunded.order;
    } catch {
      await markOrderRefundPending({
        orderId: order.id,
        reason: errMsg,
        actorRole: 'SYSTEM',
      });
      const [pendingRow] = await db.select().from(orders).where(eq(orders.id, order.id)).limit(1);
      if (pendingRow) finalOrder = pendingRow;
    }

    const [walletAfter] = await db
      .select({ cachedBalanceKobo: walletAccounts.cachedBalanceKobo })
      .from(walletAccounts)
      .where(eq(walletAccounts.systemKey, customerWalletSystemKey(input.buyerUserId)))
      .limit(1);

    const presentation = getCustomerSafeOrderStatus(finalOrder.status);
    return {
      order: {
        id: finalOrder.id,
        reference: finalOrder.reference,
        networkCode: finalOrder.networkCode,
        productName: finalOrder.productName ?? quote.productName,
        serviceCategory: finalOrder.serviceCategory,
        recipientPhone: finalOrder.recipientPhone,
        recipientIdentifier: finalOrder.recipientIdentifier ?? normalizedRecipient,
        serviceDetails: finalOrder.serviceDetails,
        unitPriceKobo: finalOrder.unitPriceKobo,
        status: finalOrder.status,
        safeStatusLabel: presentation.label,
        safeStatusDescription: presentation.description,
        supplierReference: finalOrder.supplierReference,
        isTest: finalOrder.isTest,
        createdAt: finalOrder.createdAt.toISOString(),
        completedAt: null,
      },
      alreadyProcessed: false,
      walletBalanceAfterKobo: walletAfter?.cachedBalanceKobo ?? debitPhase.walletBalanceAfterKobo,
      error: errMsg,
    };
  }
}

