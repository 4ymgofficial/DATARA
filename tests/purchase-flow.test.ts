/**
 * Phase 06 Unit & Contract Tests:
 * Covers Wallet Ledger Math, Order Lifecycle State Machine, Supplier Adapter Guards,
 * AES-256-GCM Credential Encryption, RBAC Boundaries, Validation Schemas & Rate Limiting.
 *
 * Note: These are deterministic unit/contract tests that do not dispatch live telecom transactions.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateNigerianPhone,
  generateOrderReference,
  isLiveFulfilmentMode,
} from '@/services/purchase/purchase-service';
import { validateBalancedPostings, generateLedgerReference } from '@/services/wallet/ledger-math';
import {
  isValidOrderTransition,
  assertValidOrderTransition,
  getCustomerSafeOrderStatus,
} from '@/services/orders/order-lifecycle';
import { AbsVendorAdapter } from '@/services/fulfilment/adapters/abs-vendor.adapter';
import { MeleDataAdapter } from '@/services/fulfilment/adapters/mele-data.adapter';
import { VtuGateAdapter } from '@/services/fulfilment/adapters/vtugate.adapter';
import { encryptCredential, decryptCredential } from '@/services/fulfilment/encryption';
import { parseEncryptedPayload } from '@/services/fulfilment/registry';
import { hasPermission } from '@/lib/security/rbac';
import { purchaseRequestSchema, adminOrderActionSchema } from '@/lib/validation/schemas';
import {
  checkSlidingWindowRateLimit,
  clearRateLimitBucketsForTest,
} from '@/lib/security/rate-limit';
import { AccountRole, FulfilmentStatus, LedgerDirection, NetworkCode, OrderStatus } from '@/types/domain';

test('UNIT [ORDERS]: Nigerian phone number validation normalizes valid numbers and never guesses MNO prefix', () => {
  assert.strictEqual(validateNigerianPhone('08031234567'), '+2348031234567');
  assert.strictEqual(validateNigerianPhone('0706 123 4567'), '+2347061234567');
  assert.strictEqual(validateNigerianPhone('+2349012345678'), '+2349012345678');
  assert.strictEqual(validateNigerianPhone('2348123456789'), '+2348123456789');

  assert.throws(() => validateNigerianPhone('12345'), /Invalid Nigerian phone number/);
  assert.throws(() => validateNigerianPhone('0123456789'), /Invalid Nigerian phone number/);
  assert.throws(() => validateNigerianPhone('06031234567'), /Invalid Nigerian phone number/);
});

test('UNIT [ORDERS]: Order reference and ledger reference generation format', () => {
  const orderRef = generateOrderReference();
  assert.match(orderRef, /^ORD-\d{6}-\d{6}$/);

  const ledgerRef = generateLedgerReference('PC-TX');
  assert.match(ledgerRef, /^PC-TX-[A-Z0-9]+-[A-Z0-9]+$/);
});

test('UNIT [WALLET]: Double-entry posting leg balance validation for purchase & symmetric refund', () => {
  const purchasePostings = [
    { walletAccountId: 'acc-cust-1', direction: LedgerDirection.DEBIT, amountKobo: 150_000 },
    { walletAccountId: 'acc-rev-1', direction: LedgerDirection.CREDIT, amountKobo: 150_000 },
  ];
  assert.doesNotThrow(() => validateBalancedPostings(purchasePostings));

  const refundPostings = [
    { walletAccountId: 'acc-rev-1', direction: LedgerDirection.DEBIT, amountKobo: 150_000 },
    { walletAccountId: 'acc-cust-1', direction: LedgerDirection.CREDIT, amountKobo: 150_000 },
  ];
  assert.doesNotThrow(() => validateBalancedPostings(refundPostings));

  const unbalancedPostings = [
    { walletAccountId: 'acc-cust-1', direction: LedgerDirection.DEBIT, amountKobo: 150_000 },
    { walletAccountId: 'acc-rev-1', direction: LedgerDirection.CREDIT, amountKobo: 140_000 },
  ];
  assert.throws(() => validateBalancedPostings(unbalancedPostings), /debits.*credits/);
});

test('UNIT [ORDERS]: Order lifecycle state machine allows legal transitions and rejects terminal mutations', () => {
  assert.equal(isValidOrderTransition(OrderStatus.PROCESSING, OrderStatus.SUCCESS), true);
  assert.equal(isValidOrderTransition(OrderStatus.PROCESSING, OrderStatus.UNKNOWN), true);
  assert.equal(isValidOrderTransition(OrderStatus.PROCESSING, OrderStatus.FAILED), true);
  assert.equal(isValidOrderTransition(OrderStatus.FAILED, OrderStatus.REFUNDED), true);
  assert.equal(isValidOrderTransition(OrderStatus.UNKNOWN, OrderStatus.MANUAL_REVIEW), true);
  assert.equal(isValidOrderTransition(OrderStatus.MANUAL_REVIEW, OrderStatus.REFUNDED), true);

  // Terminal states must block unauthorized transitions
  assert.equal(isValidOrderTransition(OrderStatus.REFUNDED, OrderStatus.SUCCESS), false);
  assert.equal(isValidOrderTransition(OrderStatus.REFUNDED, OrderStatus.PROCESSING), false);
  assert.throws(
    () => assertValidOrderTransition(OrderStatus.REFUNDED, OrderStatus.SUCCESS),
    /Invalid order state transition/,
  );

  // Customer-safe status labels never expose internal jargon or secrets
  const unknownSafe = getCustomerSafeOrderStatus(OrderStatus.UNKNOWN);
  assert.equal(unknownSafe.label, 'Under Investigation');
  assert.equal(unknownSafe.tone, 'warning');
});

test('UNIT [SUPPLIERS]: Template-only adapters block non-sandbox live dispatches and prefix sandbox refs', async () => {
  const prevMode = process.env.FULFILMENT_MODE;
  delete process.env.FULFILMENT_MODE;
  assert.equal(isLiveFulfilmentMode(), false);

  try {
    const adapters = [new AbsVendorAdapter(), new MeleDataAdapter(), new VtuGateAdapter()];

    for (const adapter of adapters) {
      assert.equal(adapter.meta.isTemplateOnly, true);
      assert.equal(adapter.meta.isLiveCapable, false);

      const noKeyCheck = await adapter.verifyConnection();
      assert.equal(noKeyCheck.reachable, false);

      const liveBlocked = await adapter.dispatchBundle({
        orderReference: 'ORD-000001-111111',
        idempotencyKey: 'DISPATCH:test-1234567890',
        network: NetworkCode.MTN,
        externalProductCode: 'TEST-1GB',
        recipientPhone: '+2348031234567',
        amountKobo: 30_000,
        sandboxMode: false,
      });
      assert.equal(liveBlocked.status, FulfilmentStatus.FAILED);
      assert.equal(liveBlocked.outcomeCategory, 'REJECTED');

      const sandboxOk = await adapter.dispatchBundle({
        orderReference: 'ORD-000002-222222',
        idempotencyKey: 'DISPATCH:test-1234567891',
        network: NetworkCode.MTN,
        externalProductCode: 'TEST-1GB',
        recipientPhone: '+2348031234567',
        amountKobo: 30_000,
        sandboxMode: true,
      });
      assert.equal(sandboxOk.status, FulfilmentStatus.SUCCEEDED);
      assert.match(sandboxOk.externalReference, /^SBX-/);
    }
  } finally {
    if (prevMode !== undefined) {
      process.env.FULFILMENT_MODE = prevMode;
    }
  }
});

test('UNIT [SUPPLIERS]: AES-256-GCM credential encryption envelope round-trip & tag tampering rejection', () => {
  const plaintext = 'sk_test_super_secret_supplier_key_12345';
  const encrypted = encryptCredential(plaintext);
  const serialized = `${encrypted.iv}:${encrypted.tag}:${encrypted.ciphertext}`;

  const parsed = parseEncryptedPayload(serialized, encrypted.fingerprint);
  const decrypted = decryptCredential(parsed);
  assert.strictEqual(decrypted, plaintext);

  // Tampered auth tag must throw authentication failure
  const tampered = parseEncryptedPayload(
    `${encrypted.iv}:${'0'.repeat(32)}:${encrypted.ciphertext}`,
    encrypted.fingerprint,
  );
  assert.throws(() => decryptCredential(tampered));

  // Malformed stored string must reject cleanly
  assert.throws(() => parseEncryptedPayload('bad-format', 'fp'), /malformed/);
});

test('UNIT [SECURITY]: RBAC boundaries, Zod request schemas, and sliding-window rate limits', () => {
  assert.equal(hasPermission(AccountRole.CUSTOMER, 'orders:create_retail'), true);
  assert.equal(hasPermission(AccountRole.CUSTOMER, 'orders:create_wholesale'), false);
  assert.equal(hasPermission(AccountRole.CUSTOMER, 'orders:read_all'), false);

  assert.equal(hasPermission(AccountRole.RESELLER, 'orders:create_wholesale'), true);
  assert.equal(hasPermission(AccountRole.RESELLER, 'wallet:fund_own'), true);
  assert.equal(hasPermission(AccountRole.RESELLER, 'admin:manage_suppliers'), false);

  assert.equal(hasPermission(AccountRole.ADMIN, 'orders:read_all'), true);
  assert.equal(hasPermission(AccountRole.ADMIN, 'admin:manage_suppliers'), true);

  // Purchase schema enforces UUID, valid Nigerian mobile, and idempotency key length (no price field accepted)
  const validPurchase = purchaseRequestSchema.safeParse({
    bundleId: '550e8400-e29b-41d4-a716-446655440000',
    recipientPhone: '08031234567',
    idempotencyKey: 'datara-buy-1234567890abcdef',
  });
  assert.equal(validPurchase.success, true);

  const invalidPurchase = purchaseRequestSchema.safeParse({
    bundleId: 'not-a-uuid',
    recipientPhone: '1234',
    idempotencyKey: 'short',
  });
  assert.equal(invalidPurchase.success, false);

  // Admin action schema enforces >= 10 char audit reason
  const invalidAdminAction = adminOrderActionSchema.safeParse({
    action: 'REFUND',
    reason: 'too short',
  });
  assert.equal(invalidAdminAction.success, false);

  const validAdminAction = adminOrderActionSchema.safeParse({
    action: 'QUERY_SUPPLIER',
    reason: 'Checking upstream status after timeout alert.',
  });
  assert.equal(validAdminAction.success, true);

  // Rate limit enforcement
  clearRateLimitBucketsForTest();
  const key = 'purchase:test-user';
  for (let i = 0; i < 3; i++) {
    assert.equal(checkSlidingWindowRateLimit(key, { maxRequests: 3, windowMs: 60_000 }).allowed, true);
  }
  const blocked = checkSlidingWindowRateLimit(key, { maxRequests: 3, windowMs: 60_000 });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
});
