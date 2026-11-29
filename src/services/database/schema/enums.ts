/**
 * PostgreSQL Enums for Project Connect
 */

import { pgEnum } from 'drizzle-orm/pg-core';

export const accountRoleEnum = pgEnum('account_role', ['CUSTOMER', 'RESELLER', 'ADMIN']);

export const accountStatusEnum = pgEnum('account_status', [
  'ACTIVE',
  'SUSPENDED',
  'PENDING_VERIFICATION',
]);

export const resellerApprovalStatusEnum = pgEnum('reseller_approval_status', [
  'PENDING',
  'APPROVED',
  'SUSPENDED',
]);

export const networkCodeEnum = pgEnum('network_code', ['MTN', 'AIRTEL', 'GLO', '9MOBILE']);

export const bundleCategoryEnum = pgEnum('bundle_category', [
  'SME',
  'CORPORATE_GIFTING',
  'DIRECT_DATA',
  'GIFTING',
]);

export const serviceCategoryEnum = pgEnum('service_category', [
  'DATA',
  'AIRTIME',
  'ELECTRICITY',
  'TV',
  'INTERNET',
  'GIFT_CARDS',
  'GAMING',
  'DIGITAL_PRODUCTS',
]);

export const serviceProductTypeEnum = pgEnum('service_product_type', [
  'FIXED_PRICE',
  'FLEXIBLE_AMOUNT',
  'PACKAGE_RENEWAL',
  'DIGITAL_VOUCHER',
]);

export const orderStatusEnum = pgEnum('order_status', [
  'CREATED',
  'AWAITING_PAYMENT',
  'PAID',
  'PROCESSING_FULFILMENT',
  'COMPLETED',
  'FAILED',
  'REVERSED',
  'PENDING',
  'PROCESSING',
  'SUCCESS',
  'UNKNOWN',
  'REFUND_PENDING',
  'REFUNDED',
  'MANUAL_REVIEW',
]);

export const paymentStatusEnum = pgEnum('payment_status', [
  'INITIALIZED',
  'PENDING',
  'SUCCESSFUL',
  'FAILED',
  'ABANDONED',
  'REVERSED',
]);

export const walletAccountTypeEnum = pgEnum('wallet_account_type', [
  'CUSTOMER_WALLET',
  'RESELLER_WALLET',
  'PLATFORM_REVENUE',
  'SUPPLIER_CLEARING',
  'PAYMENT_GATEWAY_CLEARING',
]);

export const ledgerDirectionEnum = pgEnum('ledger_direction', ['DEBIT', 'CREDIT']);

export const fulfilmentStatusEnum = pgEnum('fulfilment_status', [
  'QUEUED',
  'DISPATCHED',
  'SUCCEEDED',
  'FAILED',
  'TIMED_OUT',
  'UNKNOWN',
]);

export const commissionStatusEnum = pgEnum('commission_status', [
  'PENDING',
  'SETTLED',
  'REVERSED',
]);

export const ticketStatusEnum = pgEnum('ticket_status', [
  'OPEN',
  'IN_PROGRESS',
  'WAITING_FOR_CUSTOMER',
  'ESCALATED',
  'RESOLVED',
  'CLOSED',
]);

export const notificationChannelEnum = pgEnum('notification_channel', ['IN_APP', 'EMAIL']);

export const pricingRuleScopeEnum = pgEnum('pricing_rule_scope', ['GLOBAL', 'NETWORK', 'BUNDLE']);

export const markupTypeEnum = pgEnum('markup_type', ['FIXED_KOBO', 'PERCENTAGE_BPS']);

export const supplierAvailabilityStatusEnum = pgEnum('supplier_availability_status', [
  'UNKNOWN',
  'AVAILABLE',
  'UNAVAILABLE',
  'SUSPENDED',
]);

export const supplierMappingStatusEnum = pgEnum('supplier_mapping_status', [
  'UNMAPPED',
  'DRAFT',
  'PENDING_REVIEW',
  'VERIFIED',
  'REJECTED',
  'DISABLED',
]);

export const supplierIntegrationStatusEnum = pgEnum('supplier_integration_status', [
  'TEMPLATE_ONLY',
  'CONFIGURED',
  'VERIFIED',
  'ERROR',
]);

export const supplierConnectionStatusEnum = pgEnum('supplier_connection_status', [
  'DISCONNECTED',
  'CONNECTED',
  'DEGRADED',
  'UNKNOWN',
]);

export const circuitBreakerStateEnum = pgEnum('circuit_breaker_state', [
  'CLOSED',
  'OPEN',
  'HALF_OPEN',
]);

export const routingStrategyEnum = pgEnum('routing_strategy', [
  'BEST_RELIABILITY',
  'LOWEST_ELIGIBLE_COST',
  'ADMIN_PRIORITY',
  'BALANCED',
]);

export const supplierReconciliationStatusEnum = pgEnum('supplier_reconciliation_status', [
  'PENDING_QUERY',
  'RESOLVED_SUCCESS',
  'RESOLVED_FAILED',
  'ESCALATED_ADMIN',
]);

export const supplierJobTypeEnum = pgEnum('supplier_job_type', [
  'PRODUCT_SYNC',
  'HEALTH_CHECK',
  'BALANCE_SYNC',
  'RECONCILIATION',
  'REFUND_RETRY',
]);

export const supplierJobStatusEnum = pgEnum('supplier_job_status', [
  'QUEUED',
  'RUNNING',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
]);

export const priceChangeTypeEnum = pgEnum('price_change_type', [
  'CUSTOMER_RETAIL',
  'RESELLER',
  'PROMO_CUSTOMER',
  'PROMO_RESELLER',
  'MINIMUM_SELLING',
  'RULE_MARKUP',
]);
