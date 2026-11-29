/**
 * Core Domain Types & Entities
 *
 * Mirrors the planned PostgreSQL relational schema.
 * Monetary values are strictly represented in integer kobo (1 NGN = 100 kobo)
 * to eliminate IEEE-754 floating-point rounding defects.
 */

export type KoboAmount = number;

export enum AccountRole {
  CUSTOMER = 'CUSTOMER',
  RESELLER = 'RESELLER',
  ADMIN = 'ADMIN',
}

export enum AccountStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  PENDING_VERIFICATION = 'PENDING_VERIFICATION',
}

export enum NetworkCode {
  MTN = 'MTN',
  AIRTEL = 'AIRTEL',
  GLO = 'GLO',
  NINE_MOBILE = '9MOBILE',
}

export enum BundleCategory {
  SME = 'SME',
  CORPORATE_GIFTING = 'CORPORATE_GIFTING',
  DIRECT_DATA = 'DIRECT_DATA',
  GIFTING = 'GIFTING',
}

export enum ServiceCategory {
  DATA = 'DATA',
  AIRTIME = 'AIRTIME',
  ELECTRICITY = 'ELECTRICITY',
  TV = 'TV',
  INTERNET = 'INTERNET',
  GIFT_CARDS = 'GIFT_CARDS',
  GAMING = 'GAMING',
  DIGITAL_PRODUCTS = 'DIGITAL_PRODUCTS',
}

export enum ServiceProductType {
  FIXED_PRICE = 'FIXED_PRICE',
  FLEXIBLE_AMOUNT = 'FLEXIBLE_AMOUNT',
  PACKAGE_RENEWAL = 'PACKAGE_RENEWAL',
  DIGITAL_VOUCHER = 'DIGITAL_VOUCHER',
}

export type ResellerTierCode = 'STANDARD' | 'WHOLESALE_PLUS' | 'ENTERPRISE';
export type PricingRuleScope = 'GLOBAL' | 'NETWORK' | 'BUNDLE';
export type MarkupType = 'FIXED_KOBO' | 'PERCENTAGE_BPS';
export type SupplierAvailabilityStatus = 'UNKNOWN' | 'AVAILABLE' | 'UNAVAILABLE' | 'SUSPENDED';
export type SupplierMappingStatus =
  | 'UNMAPPED'
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'VERIFIED'
  | 'REJECTED'
  | 'DISABLED';
export type SupplierIntegrationStatus = 'TEMPLATE_ONLY' | 'CONFIGURED' | 'VERIFIED' | 'ERROR';
export type SupplierConnectionStatus = 'DISCONNECTED' | 'CONNECTED' | 'DEGRADED' | 'UNKNOWN';
export type CircuitBreakerState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';
export type RoutingStrategy =
  | 'BEST_RELIABILITY'
  | 'LOWEST_ELIGIBLE_COST'
  | 'ADMIN_PRIORITY'
  | 'BALANCED';
export type SupplierReconciliationStatus =
  | 'PENDING_QUERY'
  | 'RESOLVED_SUCCESS'
  | 'RESOLVED_FAILED'
  | 'ESCALATED_ADMIN';
export type SupplierJobType =
  | 'PRODUCT_SYNC'
  | 'HEALTH_CHECK'
  | 'BALANCE_SYNC'
  | 'RECONCILIATION'
  | 'REFUND_RETRY';
export type SupplierJobStatus = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED';
export type PriceChangeType =
  | 'CUSTOMER_RETAIL'
  | 'RESELLER'
  | 'PROMO_CUSTOMER'
  | 'PROMO_RESELLER'
  | 'MINIMUM_SELLING'
  | 'RULE_MARKUP';

export enum OrderStatus {
  CREATED = 'CREATED',
  AWAITING_PAYMENT = 'AWAITING_PAYMENT',
  PAID = 'PAID',
  PROCESSING_FULFILMENT = 'PROCESSING_FULFILMENT',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  REVERSED = 'REVERSED',
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  SUCCESS = 'SUCCESS',
  UNKNOWN = 'UNKNOWN',
  REFUND_PENDING = 'REFUND_PENDING',
  REFUNDED = 'REFUNDED',
  MANUAL_REVIEW = 'MANUAL_REVIEW',
}

export enum PaymentStatus {
  INITIALIZED = 'INITIALIZED',
  PENDING = 'PENDING',
  SUCCESSFUL = 'SUCCESSFUL',
  FAILED = 'FAILED',
  ABANDONED = 'ABANDONED',
  REVERSED = 'REVERSED',
}

export enum PaymentChannel {
  WALLET = 'WALLET',
  PAYSTACK_CARD = 'PAYSTACK_CARD',
  PAYSTACK_TRANSFER = 'PAYSTACK_TRANSFER',
  PAYSTACK_USSD = 'PAYSTACK_USSD',
}

export enum WalletAccountType {
  CUSTOMER_WALLET = 'CUSTOMER_WALLET',
  RESELLER_WALLET = 'RESELLER_WALLET',
  PLATFORM_REVENUE = 'PLATFORM_REVENUE',
  SUPPLIER_CLEARING = 'SUPPLIER_CLEARING',
  PAYMENT_GATEWAY_CLEARING = 'PAYMENT_GATEWAY_CLEARING',
}

export enum LedgerDirection {
  DEBIT = 'DEBIT',
  CREDIT = 'CREDIT',
}

export enum FulfilmentStatus {
  QUEUED = 'QUEUED',
  DISPATCHED = 'DISPATCHED',
  SUCCEEDED = 'SUCCEEDED',
  FAILED = 'FAILED',
  TIMED_OUT = 'TIMED_OUT',
  UNKNOWN = 'UNKNOWN',
}

export interface User {
  id: string;
  email: string;
  phoneNumber: string;
  passwordHash: string;
  status: AccountStatus;
  emailVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RoleAssignment {
  id: string;
  userId: string;
  role: AccountRole;
  assignedByUserId: string | null;
  assignedAt: string;
  revokedAt: string | null;
}

export interface CustomerProfile {
  id: string;
  userId: string;
  firstName: string;
  lastName: string;
  defaultRecipientPhone: string | null;
  kycTier: 'TIER_1' | 'TIER_2';
  createdAt: string;
  updatedAt: string;
}

export interface ResellerProfile {
  id: string;
  userId: string;
  businessName: string;
  contactName: string;
  settlementAccountBank: string | null;
  settlementAccountNumberMasked: string | null;
  tierCode: 'STANDARD' | 'WHOLESALE_PLUS' | 'ENTERPRISE';
  approvalStatus: 'PENDING' | 'APPROVED' | 'SUSPENDED';
  createdAt: string;
  updatedAt: string;
}

export interface Network {
  id: string;
  code: NetworkCode;
  name: string;
  slug: string;
  displayName: string;
  logoRef: string | null;
  brandColorHex: string;
  isActive: boolean;
  isInMaintenance: boolean;
  maintenanceMessage: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface BundleCategoryRecord {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface DataBundle {
  id: string;
  networkId: string;
  sku: string;
  name: string;
  category: string;
  allowanceMb: number;
  validityDays: number;
  validityLabel: string;
  description: string | null;
  isActive: boolean;
  isArchived: boolean;
  isFeatured: boolean;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
  priorityOrder: number;
  isActive: boolean;
  timeoutMs: number;
  createdAt: string;
}

export interface SupplierProductMapping {
  id: string;
  supplierId: string;
  dataBundleId: string;
  externalProductCode: string;
  supplierProductName: string | null;
  supplierCategory: string | null;
  supplierCostKobo: KoboAmount | null;
  supplierAvailabilityStatus: SupplierAvailabilityStatus;
  mappingStatus: SupplierMappingStatus;
  lastSyncedAt: string | null;
  isActive: boolean;
  updatedAt: string;
}

export interface BundlePricingConfig {
  id: string;
  dataBundleId: string;
  customerPriceKobo: KoboAmount;
  resellerPriceKobo: KoboAmount;
  promoCustomerPriceKobo: KoboAmount | null;
  promoResellerPriceKobo: KoboAmount | null;
  promoStartsAt: string | null;
  promoEndsAt: string | null;
  isPromoActive: boolean;
  minResellerTier: ResellerTierCode | null;
  minSellingPriceKobo: KoboAmount;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
  version: number;
  updatedByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PricingRule {
  id: string;
  code: string;
  name: string;
  scope: PricingRuleScope;
  networkId: string | null;
  dataBundleId: string | null;
  targetRole: AccountRole;
  resellerTier: ResellerTierCode | null;
  markupType: MarkupType;
  fixedMarkupKobo: KoboAmount;
  percentageMarkupBps: number;
  minSellingPriceKobo: KoboAmount;
  priority: number;
  isActive: boolean;
  version: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  updatedByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PricingHistoryRecord {
  id: string;
  dataBundleId: string | null;
  pricingRuleId: string | null;
  priceType: PriceChangeType;
  previousPriceKobo: KoboAmount | null;
  newPriceKobo: KoboAmount | null;
  adminUserId: string;
  reason: string;
  createdAt: string;
}

export interface AuthoritativePriceQuote {
  bundleId: string;
  sku: string;
  networkCode: NetworkCode;
  networkName: string;
  bundleName: string;
  allowanceMb: number;
  validityDays: number;
  validityLabel: string;
  category: string;
  currency: 'NGN';
  audienceRole: AccountRole | 'PUBLIC';
  basePriceKobo: KoboAmount;
  appliedMarkupKobo: KoboAmount;
  promoPriceKobo: KoboAmount | null;
  promoApplied: boolean;
  finalPriceKobo: KoboAmount;
  retailBenchmarkKobo: KoboAmount;
  estimatedResellerMarginKobo: KoboAmount | null;
  pricingRuleCode: string;
  pricingVersion: number;
  priceSource: 'DEFAULT_PRICE' | 'PROMO' | 'RULE_OVERRIDE' | 'SCHEDULED_BUNDLE_PRICE';
  isPurchasablePreview: boolean;
  unavailabilityReason: string | null;
}

export interface PriceBook {
  id: string;
  code: string;
  name: string;
  targetRole: AccountRole.CUSTOMER | AccountRole.RESELLER;
  isDefault: boolean;
  effectiveFrom: string;
  effectiveTo: string | null;
}

export interface BundlePrice {
  id: string;
  priceBookId: string;
  dataBundleId: string;
  sellingPriceKobo: KoboAmount;
  updatedAt: string;
}

export interface Order {
  id: string;
  reference: string;
  idempotencyKey: string;
  buyerUserId: string;
  buyerRole: AccountRole;
  dataBundleId: string;
  networkCode: NetworkCode;
  recipientPhone: string;
  unitPriceKobo: KoboAmount;
  costPriceKobo: KoboAmount;
  status: OrderStatus;
  createdAt: string;
  completedAt: string | null;
}

export interface Payment {
  id: string;
  orderId: string | null;
  userId: string;
  reference: string;
  gatewayProvider: 'PAYSTACK' | 'INTERNAL_WALLET';
  channel: PaymentChannel;
  amountKobo: KoboAmount;
  feeKobo: KoboAmount;
  status: PaymentStatus;
  verifiedAt: string | null;
  createdAt: string;
}

export interface WalletAccount {
  id: string;
  ownerUserId: string | null;
  accountType: WalletAccountType;
  currency: 'NGN';
  cachedBalanceKobo: KoboAmount;
  isFrozen: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LedgerTransaction {
  id: string;
  reference: string;
  idempotencyKey: string;
  category:
    | 'WALLET_FUNDING'
    | 'DATA_PURCHASE'
    | 'AIRTIME_PURCHASE'
    | 'BILL_PAYMENT'
    | 'DIGITAL_PURCHASE'
    | 'REVERSAL'
    | 'COMMISSION_SETTLEMENT'
    | 'ADJUSTMENT';
  description: string;
  relatedOrderId: string | null;
  relatedPaymentId: string | null;
  postedAt: string;
}

export interface LedgerEntry {
  id: string;
  ledgerTransactionId: string;
  walletAccountId: string;
  direction: LedgerDirection;
  amountKobo: KoboAmount;
  createdAt: string;
}

export interface FulfilmentAttempt {
  id: string;
  orderId: string;
  supplierId: string;
  attemptNumber: number;
  idempotencyKey: string;
  externalReference: string | null;
  status: FulfilmentStatus;
  failureCode: string | null;
  failureMessage: string | null;
  requestedAt: string;
  respondedAt: string | null;
}

export interface WebhookEvent {
  id: string;
  provider: 'PAYSTACK' | 'SUPPLIER';
  eventType: string;
  externalEventId: string;
  signatureVerified: boolean;
  payloadHash: string;
  processingStatus: 'RECEIVED' | 'PROCESSED' | 'IGNORED' | 'FAILED';
  receivedAt: string;
  processedAt: string | null;
}

export interface AuditEvent {
  id: string;
  actorUserId: string | null;
  actorRole: AccountRole | 'SYSTEM';
  action: string;
  resourceType: string;
  resourceId: string;
  ipAddressMasked: string | null;
  metadata: Record<string, string | number | boolean | null>;
  createdAt: string;
}
