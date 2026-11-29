/**
 * Zod Validation Schemas (Phase 02)
 *
 * Shared input schemas enforced on server-side API route handlers and client forms.
 */

import { z } from 'zod';
import { NetworkCode, PaymentChannel } from '@/types/domain';

const NIGERIAN_PHONE_REGEX = /^(?:\+?234|0)(70|80|81|90|91)\d{8}$/;

export const nigerianPhoneSchema = z
  .string()
  .trim()
  .regex(NIGERIAN_PHONE_REGEX, 'Enter a valid 11-digit Nigerian mobile number (e.g. 08031234567)');

export const koboAmountSchema = z
  .number()
  .int('Amount must be an integer kobo value')
  .positive('Amount must be greater than zero')
  .max(100_000_000_00, 'Amount exceeds single-transaction ceiling');

export const idempotencyKeySchema = z
  .string()
  .trim()
  .min(16, 'Idempotency key must be at least 16 characters')
  .max(128, 'Idempotency key must not exceed 128 characters');

export const passwordPolicySchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128, 'Password must not exceed 128 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one number');

export const loginInputSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean().optional().default(true),
});

export const registerInputSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Enter your full name')
      .max(160, 'Full name is too long'),
    email: z.string().trim().email('Enter a valid email address'),
    password: passwordPolicySchema,
    confirmPassword: z.string(),
    acceptedTerms: z.literal(true, {
      error: 'You must accept the terms and privacy policy',
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(10, 'Reset token is invalid or missing'),
    newPassword: passwordPolicySchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export const resellerApprovalSchema = z.object({
  approvalStatus: z.enum(['APPROVED', 'SUSPENDED']),
  tierCode: z.enum(['STANDARD', 'WHOLESALE_PLUS', 'ENTERPRISE']).optional(),
});

export const dataPurchaseDraftSchema = z.object({
  network: z.nativeEnum(NetworkCode),
  bundleSku: z.string().trim().min(3),
  recipientPhone: nigerianPhoneSchema,
  paymentChannel: z.nativeEnum(PaymentChannel),
  idempotencyKey: idempotencyKeySchema,
});

export const supportTicketCreateSchema = z.object({
  subject: z.string().trim().min(5).max(180),
  message: z.string().trim().min(10).max(4000),
  category: z.enum(['PURCHASE', 'PAYMENT', 'ACCOUNT', 'RESELLER', 'OTHER']).default('OTHER'),
  orderId: z.string().uuid().optional(),
});

export const supportReplySchema = z.object({
  message: z.string().trim().min(1).max(4000),
});

export const adminSupportUpdateSchema = z.object({
  status: z.enum(['OPEN', 'IN_PROGRESS', 'WAITING_FOR_CUSTOMER', 'ESCALATED', 'RESOLVED', 'CLOSED']).optional(),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional(),
  assignToMe: z.boolean().optional(),
  reply: z.string().trim().min(1).max(4000).optional(),
  internalNote: z.string().trim().min(1).max(4000).optional(),
}).refine((value) => value.status !== undefined || value.priority !== undefined || value.assignToMe !== undefined || value.reply !== undefined || value.internalNote !== undefined, {
  message: 'Provide a status change or internal note',
});

export const contactInquirySchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(120),
  email: z.string().trim().email('Enter a valid email address'),
  accountInterest: z.enum(['Customer Support', 'Reseller Partnership', 'Enterprise Integration']),
  message: z.string().trim().min(10, 'Please include at least 10 characters').max(2000),
});

export const MIN_WALLET_FUNDING_KOBO = 10_000; // ₦100.00
export const MAX_WALLET_FUNDING_KOBO = 50_000_000; // ₦500,000.00

export const walletFundInitializeSchema = z.object({
  amountKobo: z
    .number()
    .int('Funding amount must be in whole kobo')
    .min(MIN_WALLET_FUNDING_KOBO, 'Minimum wallet funding amount is ₦100.00')
    .max(MAX_WALLET_FUNDING_KOBO, 'Maximum single wallet funding amount is ₦500,000.00'),
  channel: z
    .enum([
      PaymentChannel.PAYSTACK_CARD,
      PaymentChannel.PAYSTACK_TRANSFER,
      PaymentChannel.PAYSTACK_USSD,
    ])
    .optional()
    .default(PaymentChannel.PAYSTACK_CARD),
  idempotencyKey: idempotencyKeySchema.optional(),
});

export const walletFundVerifySchema = z.object({
  reference: z
    .string()
    .trim()
    .min(6, 'Payment reference is required')
    .max(80, 'Payment reference is too long')
    .regex(/^[A-Za-z0-9_-]+$/, 'Invalid payment reference format'),
});

export const adminPaymentQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: z
    .enum(['ALL', 'INITIALIZED', 'PENDING', 'SUCCESSFUL', 'FAILED', 'ABANDONED', 'REVERSED'])
    .optional()
    .default('ALL'),
  q: z.string().trim().max(120).optional().default(''),
});

export const adminLedgerAdjustmentSchema = z.object({
  targetUserId: z.string().uuid('Target user ID must be a valid UUID'),
  direction: z.enum(['DEBIT', 'CREDIT']),
  amountKobo: koboAmountSchema,
  reason: z
    .string()
    .trim()
    .min(10, 'Provide a clear audit reason (minimum 10 characters)')
    .max(500, 'Audit reason is too long'),
  idempotencyKey: idempotencyKeySchema,
});

export const nonNegativeKoboSchema = z
  .number()
  .int('Amount must be an integer kobo value')
  .min(0, 'Amount cannot be negative')
  .max(100_000_000_00, 'Amount exceeds ceiling');

export const networkUpdateSchema = z.object({
  displayName: z.string().trim().min(2, 'Display name is required').max(120).optional(),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase letters, numbers, or hyphens')
    .optional(),
  logoRef: z.string().trim().max(160).nullable().optional(),
  brandColorHex: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Brand colour must be a 6-digit hex code')
    .optional(),
  isActive: z.boolean().optional(),
  isInMaintenance: z.boolean().optional(),
  maintenanceMessage: z.string().trim().max(300).nullable().optional(),
  sortOrder: z.number().int().min(0).max(1000).optional(),
});

export const bundleCategoryCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Category code must be at least 2 characters')
    .max(64)
    .regex(/^[A-Z0-9_]+$/, 'Category code must use uppercase letters, numbers, or underscores'),
  name: z.string().trim().min(2, 'Category name is required').max(120),
  description: z.string().trim().max(400).nullable().optional(),
  sortOrder: z.number().int().min(0).max(1000).optional().default(50),
});

export const bundleCreateSchema = z.object({
  networkId: z.string().uuid('Valid network ID is required'),
  sku: z
    .string()
    .trim()
    .min(3, 'SKU must be at least 3 characters')
    .max(64)
    .regex(/^[A-Z0-9_-]+$/, 'SKU must use uppercase letters, numbers, hyphens, or underscores'),
  name: z.string().trim().min(2, 'Bundle name is required').max(160),
  category: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[A-Z0-9_]+$/, 'Category code must use uppercase letters, numbers, or underscores'),
  allowanceMb: z.number().int().positive('Allowance must be > 0 MB').max(10_485_760),
  validityDays: z.number().int().positive('Validity days must be > 0').max(3650),
  validityLabel: z.string().trim().min(1, 'Validity label is required').max(64),
  description: z.string().trim().max(600).nullable().optional(),
  isActive: z.boolean().optional().default(true),
  isFeatured: z.boolean().optional().default(false),
  displayOrder: z.number().int().min(0).max(10_000).optional().default(0),
  customerPriceKobo: nonNegativeKoboSchema,
  resellerPriceKobo: nonNegativeKoboSchema,
  minSellingPriceKobo: nonNegativeKoboSchema.optional().default(0),
  minResellerTier: z.enum(['STANDARD', 'WHOLESALE_PLUS', 'ENTERPRISE']).nullable().optional(),
  reason: z.string().trim().max(500).optional(),
});

export const bundleUpdateSchema = z.object({
  networkId: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(160).optional(),
  category: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[A-Z0-9_]+$/)
    .optional(),
  allowanceMb: z.number().int().positive().max(10_485_760).optional(),
  validityDays: z.number().int().positive().max(3650).optional(),
  validityLabel: z.string().trim().min(1).max(64).optional(),
  description: z.string().trim().max(600).nullable().optional(),
  isActive: z.boolean().optional(),
  isArchived: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
  displayOrder: z.number().int().min(0).max(10_000).optional(),
});

export const bundleBulkActionSchema = z.object({
  bundleIds: z.array(z.string().uuid()).min(1, 'Select at least one bundle').max(100),
  action: z.enum(['ACTIVATE', 'DEACTIVATE', 'ARCHIVE', 'RESTORE', 'FEATURE', 'UNFEATURE']),
  confirmed: z.literal(true, {
    error: 'Bulk catalogue modifications require explicit confirmation',
  }),
});

export const bundlePricingUpdateSchema = z
  .object({
    dataBundleId: z.string().uuid('Valid bundle ID is required'),
    customerPriceKobo: nonNegativeKoboSchema,
    resellerPriceKobo: nonNegativeKoboSchema,
    promoCustomerPriceKobo: nonNegativeKoboSchema.nullable().optional(),
    promoResellerPriceKobo: nonNegativeKoboSchema.nullable().optional(),
    promoStartsAt: z.string().datetime().nullable().optional(),
    promoEndsAt: z.string().datetime().nullable().optional(),
    isPromoActive: z.boolean().optional().default(false),
    minResellerTier: z.enum(['STANDARD', 'WHOLESALE_PLUS', 'ENTERPRISE']).nullable().optional(),
    minSellingPriceKobo: nonNegativeKoboSchema.optional().default(0),
    effectiveFrom: z.string().datetime().optional(),
    effectiveTo: z.string().datetime().nullable().optional(),
    reason: z
      .string()
      .trim()
      .min(5, 'Provide a clear audit reason (minimum 5 characters)')
      .max(500),
  })
  .refine((data) => data.customerPriceKobo >= data.minSellingPriceKobo, {
    path: ['customerPriceKobo'],
    message: 'Customer price cannot be below minimum selling price',
  })
  .refine((data) => data.resellerPriceKobo >= data.minSellingPriceKobo, {
    path: ['resellerPriceKobo'],
    message: 'Reseller price cannot be below minimum selling price',
  })
  .refine(
    (data) =>
      data.promoCustomerPriceKobo === null ||
      data.promoCustomerPriceKobo === undefined ||
      data.promoCustomerPriceKobo >= data.minSellingPriceKobo,
    {
      path: ['promoCustomerPriceKobo'],
      message: 'Promotional customer price cannot be below minimum selling price',
    },
  )
  .refine(
    (data) =>
      data.promoResellerPriceKobo === null ||
      data.promoResellerPriceKobo === undefined ||
      data.promoResellerPriceKobo >= data.minSellingPriceKobo,
    {
      path: ['promoResellerPriceKobo'],
      message: 'Promotional reseller price cannot be below minimum selling price',
    },
  )
  .refine(
    (data) => {
      if (!data.promoStartsAt || !data.promoEndsAt) return true;
      return new Date(data.promoEndsAt).getTime() > new Date(data.promoStartsAt).getTime();
    },
    {
      path: ['promoEndsAt'],
      message: 'Promotion end timestamp must be after promotion start timestamp',
    },
  )
  .refine(
    (data) => {
      if (!data.effectiveFrom || !data.effectiveTo) return true;
      return new Date(data.effectiveTo).getTime() > new Date(data.effectiveFrom).getTime();
    },
    {
      path: ['effectiveTo'],
      message: 'Pricing expiry timestamp must be after effective date',
    },
  );

export const pricingRuleUpsertSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(3)
      .max(64)
      .regex(/^[A-Z0-9_-]+$/, 'Rule code must use uppercase letters, numbers, hyphens, or underscores'),
    name: z.string().trim().min(2).max(140),
    scope: z.enum(['GLOBAL', 'NETWORK', 'BUNDLE']),
    networkId: z.string().uuid().nullable().optional(),
    dataBundleId: z.string().uuid().nullable().optional(),
    targetRole: z.enum(['CUSTOMER', 'RESELLER']),
    resellerTier: z.enum(['STANDARD', 'WHOLESALE_PLUS', 'ENTERPRISE']).nullable().optional(),
    markupType: z.enum(['FIXED_KOBO', 'PERCENTAGE_BPS']),
    fixedMarkupKobo: nonNegativeKoboSchema.optional().default(0),
    percentageMarkupBps: z.number().int().min(0).max(100_000).optional().default(0),
    minSellingPriceKobo: nonNegativeKoboSchema.optional().default(0),
    priority: z.number().int().min(1).max(1000).optional().default(100),
    isActive: z.boolean().optional().default(true),
    effectiveFrom: z.string().datetime().optional(),
    effectiveTo: z.string().datetime().nullable().optional(),
    reason: z.string().trim().min(5, 'Provide a clear audit reason (minimum 5 characters)').max(500),
  })
  .refine((data) => (data.scope === 'NETWORK' ? Boolean(data.networkId) : true), {
    path: ['networkId'],
    message: 'Network ID is required for NETWORK-scoped pricing rules',
  })
  .refine((data) => (data.scope === 'BUNDLE' ? Boolean(data.dataBundleId) : true), {
    path: ['dataBundleId'],
    message: 'Bundle ID is required for BUNDLE-scoped pricing rules',
  });

export const supplierMappingUpsertSchema = z.object({
  supplierId: z.string().uuid('Valid supplier ID is required'),
  dataBundleId: z.string().uuid('Valid bundle ID is required'),
  externalProductCode: z.string().trim().min(1, 'Supplier product ID is required').max(120),
  supplierProductName: z.string().trim().max(160).nullable().optional(),
  supplierCategory: z.string().trim().max(64).nullable().optional(),
  supplierCostKobo: nonNegativeKoboSchema.nullable().optional(),
  supplierAvailabilityStatus: z
    .enum(['UNKNOWN', 'AVAILABLE', 'UNAVAILABLE', 'SUSPENDED'])
    .optional()
    .default('UNKNOWN'),
  mappingStatus: z.enum(['UNMAPPED', 'DRAFT', 'VERIFIED', 'DISABLED']).optional().default('DRAFT'),
  isActive: z.boolean().optional().default(true),
});

export const catalogueQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(24),
  network: z.union([z.literal('ALL'), z.nativeEnum(NetworkCode)]).optional().default('ALL'),
  category: z.string().trim().max(64).optional().default('ALL'),
  status: z.enum(['ALL', 'ACTIVE', 'INACTIVE', 'ARCHIVED']).optional().default('ALL'),
  featured: z.enum(['ALL', 'TRUE', 'FALSE']).optional().default('ALL'),
  q: z.string().trim().max(120).optional().default(''),
});

export const catalogueQuoteSchema = z.object({
  bundleId: z.string().uuid('Valid bundle ID is required'),
  recipientPhone: nigerianPhoneSchema.optional(),
});

export const purchaseRequestSchema = z.object({
  bundleId: z.string().uuid('Valid bundle ID is required'),
  recipientPhone: nigerianPhoneSchema,
  idempotencyKey: idempotencyKeySchema,
});

export const adminOrderActionSchema = z.object({
  action: z.enum(['MARK_SUCCESS', 'REFUND', 'RETRY_REFUND', 'QUERY_SUPPLIER', 'ESCALATE']),
  reason: z
    .string()
    .trim()
    .min(10, 'Provide a clear audit reason or verification evidence (minimum 10 characters)')
    .max(500, 'Reason is too long'),
});


