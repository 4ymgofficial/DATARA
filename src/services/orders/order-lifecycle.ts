/**
 * DATARA Phase 06: Order Lifecycle State Machine & Immutable Order Events
 *
 * Enforces legal order state transitions, writes immutable audit trail rows to
 * `order_events`, and maps internal states into customer-safe display labels.
 */

import { ApplicationError } from '@/lib/security/errors';
import { getDb, type AppDatabase } from '@/services/database/client';
import { orderEvents } from '@/services/database/schema';
import { AccountRole, OrderStatus } from '@/types/domain';

export type DbOrTx = AppDatabase | Parameters<Parameters<AppDatabase['transaction']>[0]>[0];

export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  [OrderStatus.CREATED]: [
    OrderStatus.PENDING,
    OrderStatus.PROCESSING,
    OrderStatus.AWAITING_PAYMENT,
    OrderStatus.PAID,
    OrderStatus.FAILED,
  ],
  [OrderStatus.AWAITING_PAYMENT]: [
    OrderStatus.PAID,
    OrderStatus.PENDING,
    OrderStatus.PROCESSING,
    OrderStatus.FAILED,
  ],
  [OrderStatus.PAID]: [
    OrderStatus.PROCESSING,
    OrderStatus.PROCESSING_FULFILMENT,
    OrderStatus.SUCCESS,
    OrderStatus.COMPLETED,
    OrderStatus.UNKNOWN,
    OrderStatus.FAILED,
    OrderStatus.REFUND_PENDING,
    OrderStatus.REFUNDED,
  ],
  [OrderStatus.PENDING]: [
    OrderStatus.PROCESSING,
    OrderStatus.SUCCESS,
    OrderStatus.FAILED,
    OrderStatus.UNKNOWN,
    OrderStatus.REFUND_PENDING,
    OrderStatus.REFUNDED,
  ],
  [OrderStatus.PROCESSING]: [
    OrderStatus.SUCCESS,
    OrderStatus.COMPLETED,
    OrderStatus.FAILED,
    OrderStatus.UNKNOWN,
    OrderStatus.REFUND_PENDING,
    OrderStatus.REFUNDED,
    OrderStatus.MANUAL_REVIEW,
  ],
  [OrderStatus.PROCESSING_FULFILMENT]: [
    OrderStatus.SUCCESS,
    OrderStatus.COMPLETED,
    OrderStatus.FAILED,
    OrderStatus.UNKNOWN,
    OrderStatus.REFUND_PENDING,
    OrderStatus.REFUNDED,
    OrderStatus.MANUAL_REVIEW,
  ],
  [OrderStatus.UNKNOWN]: [
    OrderStatus.SUCCESS,
    OrderStatus.COMPLETED,
    OrderStatus.FAILED,
    OrderStatus.MANUAL_REVIEW,
    OrderStatus.REFUND_PENDING,
    OrderStatus.REFUNDED,
  ],
  [OrderStatus.MANUAL_REVIEW]: [
    OrderStatus.SUCCESS,
    OrderStatus.COMPLETED,
    OrderStatus.FAILED,
    OrderStatus.REFUND_PENDING,
    OrderStatus.REFUNDED,
  ],
  [OrderStatus.FAILED]: [
    OrderStatus.REFUND_PENDING,
    OrderStatus.REFUNDED,
    OrderStatus.REVERSED,
  ],
  [OrderStatus.REFUND_PENDING]: [
    OrderStatus.REFUNDED,
    OrderStatus.REVERSED,
    OrderStatus.MANUAL_REVIEW,
  ],
  [OrderStatus.SUCCESS]: [
    OrderStatus.REFUND_PENDING,
    OrderStatus.REFUNDED,
    OrderStatus.REVERSED,
  ],
  [OrderStatus.COMPLETED]: [
    OrderStatus.REFUND_PENDING,
    OrderStatus.REFUNDED,
    OrderStatus.REVERSED,
  ],
  [OrderStatus.REFUNDED]: [],
  [OrderStatus.REVERSED]: [],
};

export function isValidOrderTransition(
  fromStatus: OrderStatus | null,
  toStatus: OrderStatus,
): boolean {
  if (fromStatus === null) {
    return true;
  }
  if (fromStatus === toStatus) {
    return true;
  }
  const allowed = ALLOWED_ORDER_TRANSITIONS[fromStatus] ?? [];
  return allowed.includes(toStatus);
}

export function assertValidOrderTransition(
  fromStatus: OrderStatus | null,
  toStatus: OrderStatus,
): void {
  if (!isValidOrderTransition(fromStatus, toStatus)) {
    throw new ApplicationError(
      'CONFLICT',
      `Invalid order state transition from ${fromStatus} to ${toStatus}.`,
      409,
    );
  }
}

export async function recordOrderEvent(
  dbOrTx: DbOrTx | null,
  input: {
    readonly orderId: string;
    readonly fromStatus: OrderStatus | null;
    readonly toStatus: OrderStatus;
    readonly actorUserId?: string | null;
    readonly actorRole?: AccountRole | 'SYSTEM';
    readonly reason: string;
    readonly metadata?: Record<string, string | number | boolean | null>;
  },
): Promise<void> {
  const executor = dbOrTx ?? getDb();
  await executor.insert(orderEvents).values({
    orderId: input.orderId,
    fromStatus: input.fromStatus,
    toStatus: input.toStatus,
    actorUserId: input.actorUserId ?? null,
    actorRole: input.actorRole ?? 'SYSTEM',
    reason: input.reason,
    metadata: input.metadata ?? {},
  });
}

export interface CustomerSafeStatusPresentation {
  readonly label: string;
  readonly description: string;
  readonly tone: 'success' | 'warning' | 'error' | 'info' | 'neutral';
}

export function getCustomerSafeOrderStatus(status: string): CustomerSafeStatusPresentation {
  switch (status) {
    case OrderStatus.SUCCESS:
    case OrderStatus.COMPLETED:
      return {
        label: 'Successful',
        description: 'Order completed cleanly. View transaction details for reference.',
        tone: 'success',
      };
    case OrderStatus.PROCESSING:
    case OrderStatus.PROCESSING_FULFILMENT:
    case OrderStatus.PENDING:
    case OrderStatus.PAID:
    case OrderStatus.CREATED:
      return {
        label: 'Processing',
        description: 'Your data order is currently being processed.',
        tone: 'info',
      };
    case OrderStatus.UNKNOWN:
    case OrderStatus.MANUAL_REVIEW:
      return {
        label: 'Under Investigation',
        description:
          'Fulfilment status could not be immediately confirmed. Reconciliation is verifying with the supplier before any refund or completion.',
        tone: 'warning',
      };
    case OrderStatus.REFUND_PENDING:
      return {
        label: 'Refund Processing',
        description: 'Purchase failed; automatic wallet refund is being finalized.',
        tone: 'warning',
      };
    case OrderStatus.REFUNDED:
    case OrderStatus.REVERSED:
      return {
        label: 'Refunded',
        description: 'Order failed and your wallet has been credited back in full.',
        tone: 'warning',
      };
    case OrderStatus.FAILED:
      return {
        label: 'Failed',
        description: 'Order failed during processing.',
        tone: 'error',
      };
    default:
      return {
        label: status,
        description: 'Order status recorded.',
        tone: 'neutral',
      };
  }
}
