/**
 * Phase 03 Wallet, Paystack Test-Mode & Double-Entry Ledger Tests
 *
 * Boundary disclosure:
 * - Paystack REST API HTTP responses are mocked via globalThis.fetch stubs where noted;
 *   mocked tests verify request/response handling and do NOT prove a real Paystack charge occurred.
 * - Database-persisted flows fail closed in the build sandbox when DATABASE_URL is unset.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import {
  assertIntegerKobo,
  formatNairaFromKobo,
  parseNairaInputToKobo,
} from '../src/lib/utils/currency';
import {
  MAX_WALLET_FUNDING_KOBO,
  MIN_WALLET_FUNDING_KOBO,
  adminLedgerAdjustmentSchema,
  adminPaymentQuerySchema,
  walletFundInitializeSchema,
  walletFundVerifySchema,
} from '../src/lib/validation/schemas';
import {
  assertResourceOwnerOrAdmin,
  requirePermission,
  type AuthenticatedContext,
} from '../src/lib/security/auth-guards';
import { ApplicationError } from '../src/lib/security/errors';
import {
  calculateAccountBalanceFromEntries,
  canTransitionPaymentStatus,
  validateBalancedPostings,
} from '../src/services/wallet/ledger-math';
import {
  evaluatePaystackVerificationData,
  getPaystackRuntimeConfig,
  verifyPaystackHmacSignature,
} from '../src/services/payments/paystack-validator';
import { PaystackTestGateway } from '../src/services/payments/paystack-gateway';
import { GET as getWallet } from '../src/app/api/wallet/route';
import { POST as postWalletInit } from '../src/app/api/wallet/fund/initialize/route';
import { POST as postWalletVerify } from '../src/app/api/wallet/fund/verify/route';
import { POST as postPaystackWebhook } from '../src/app/api/webhooks/paystack/route';
import { GET as getAdminPayments } from '../src/app/api/admin/payments/route';
import { POST as postAdminReconcile } from '../src/app/api/admin/reconcile/route';
import {
  AccountRole,
  AccountStatus,
  LedgerDirection,
  PaymentChannel,
  PaymentStatus,
} from '../src/types/domain';

test('Integer-kobo parsing and arithmetic eliminate IEEE-754 floating-point drift', () => {
  // 19.99 * 100 in JS float is 1998.9999999999998; string parser yields exact 1999
  assert.equal(parseNairaInputToKobo('19.99'), 1999);
  assert.equal(parseNairaInputToKobo('2,500.50'), 250050);
  assert.equal(parseNairaInputToKobo('1000'), 100000);
  assert.throws(() => parseNairaInputToKobo('100.123'), RangeError);
  assert.throws(() => parseNairaInputToKobo('-500'), RangeError);
  assert.throws(() => assertIntegerKobo(12.34), RangeError);
  assert.match(formatNairaFromKobo(250050), /2,500\.50/);
});

test('Wallet funding validation enforces min/max bounds and valid payment references', () => {
  assert.equal(
    walletFundInitializeSchema.safeParse({
      amountKobo: MIN_WALLET_FUNDING_KOBO,
      channel: PaymentChannel.PAYSTACK_CARD,
    }).success,
    true,
  );
  assert.equal(
    walletFundInitializeSchema.safeParse({
      amountKobo: MIN_WALLET_FUNDING_KOBO - 1,
    }).success,
    false,
  );
  assert.equal(
    walletFundInitializeSchema.safeParse({
      amountKobo: MAX_WALLET_FUNDING_KOBO + 1,
    }).success,
    false,
  );
  assert.equal(
    walletFundInitializeSchema.safeParse({
      amountKobo: 1500.5,
    }).success,
    false,
  );

  assert.equal(walletFundVerifySchema.safeParse({ reference: 'PC-FUND-ABC123' }).success, true);
  assert.equal(walletFundVerifySchema.safeParse({ reference: 'bad ref /../' }).success, false);

  assert.equal(
    adminPaymentQuerySchema.safeParse({ page: 1, pageSize: 20, status: 'SUCCESSFUL' }).success,
    true,
  );
  assert.equal(
    adminLedgerAdjustmentSchema.safeParse({
      targetUserId: '11111111-1111-4111-8111-111111111111',
      direction: 'CREDIT',
      amountKobo: 50000,
      reason: 'Manual verified settlement reconciliation correction',
      idempotencyKey: 'adj-key-123456789012',
    }).success,
    true,
  );
});

test('Paystack runtime configuration rejects live mode and sk_live_ keys in Phase 03', () => {
  const prevMode = process.env.PAYMENT_MODE;
  const prevSecret = process.env.PAYSTACK_SECRET_KEY;
  const prevPublic = process.env.PAYSTACK_PUBLIC_KEY;

  try {
    process.env.PAYMENT_MODE = 'live';
    process.env.PAYSTACK_SECRET_KEY = 'sk_test_dummy_12345';
    assert.equal(getPaystackRuntimeConfig().isConfigured, false);

    process.env.PAYMENT_MODE = 'test';
    process.env.PAYSTACK_SECRET_KEY = 'sk_live_forbidden_key';
    assert.equal(getPaystackRuntimeConfig().isConfigured, false);

    process.env.PAYSTACK_SECRET_KEY = 'sk_test_example_placeholder';
    process.env.PAYSTACK_PUBLIC_KEY = 'pk_live_forbidden_key';
    assert.equal(getPaystackRuntimeConfig().isConfigured, false);

    process.env.PAYSTACK_PUBLIC_KEY = 'pk_test_example_placeholder';
    assert.equal(getPaystackRuntimeConfig().isConfigured, true);
  } finally {
    if (prevMode === undefined) delete process.env.PAYMENT_MODE;
    else process.env.PAYMENT_MODE = prevMode;
    if (prevSecret === undefined) delete process.env.PAYSTACK_SECRET_KEY;
    else process.env.PAYSTACK_SECRET_KEY = prevSecret;
    if (prevPublic === undefined) delete process.env.PAYSTACK_PUBLIC_KEY;
    else process.env.PAYSTACK_PUBLIC_KEY = prevPublic;
  }
});

test('PaystackTestGateway initializes and verifies test transactions (mocked Paystack HTTP)', async () => {
  const prevMode = process.env.PAYMENT_MODE;
  const prevSecret = process.env.PAYSTACK_SECRET_KEY;
  const prevBaseUrl = process.env.PAYSTACK_BASE_URL;
  const originalFetch = globalThis.fetch;

  process.env.PAYMENT_MODE = 'test';
  process.env.PAYSTACK_SECRET_KEY = 'sk_test_mock_only_000000';
  process.env.PAYSTACK_BASE_URL = 'https://api.paystack.co';

  try {
    const gateway = new PaystackTestGateway();

    // Mocked Paystack /transaction/initialize response
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          status: true,
          message: 'Authorization URL created',
          data: {
            authorization_url: 'https://checkout.paystack.com/test_mock_session',
            access_code: 'acc_mock_123',
            reference: 'PC-FUND-MOCK-001',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch;

    const init = await gateway.initializeCharge({
      orderReference: 'PC-FUND-MOCK-001',
      userId: '11111111-1111-4111-8111-111111111111',
      email: 'buyer@example.ng',
      amountKobo: 250000,
      channel: PaymentChannel.PAYSTACK_CARD,
      callbackUrl: 'http://localhost:3000/dashboard/wallet?reference=PC-FUND-MOCK-001',
      idempotencyKey: 'idem-mock-001-123456',
    });

    assert.equal(init.providerReference, 'PC-FUND-MOCK-001');
    assert.equal(init.authorizationUrl, 'https://checkout.paystack.com/test_mock_session');

    // Mocked Paystack /transaction/verify response
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          status: true,
          message: 'Verification successful',
          data: {
            status: 'success',
            reference: 'PC-FUND-MOCK-001',
            amount: 250000,
            fees: 3750,
            currency: 'NGN',
            channel: 'card',
            paid_at: '2026-11-26T12:00:00.000Z',
            gateway_response: 'Successful',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch;

    const verified = await gateway.verifyTransaction('PC-FUND-MOCK-001');
    assert.equal(verified.status, PaymentStatus.SUCCESSFUL);
    assert.equal(verified.amountKobo, 250000);
    assert.equal(verified.feeKobo, 3750);
  } finally {
    globalThis.fetch = originalFetch;
    if (prevMode === undefined) delete process.env.PAYMENT_MODE;
    else process.env.PAYMENT_MODE = prevMode;
    if (prevSecret === undefined) delete process.env.PAYSTACK_SECRET_KEY;
    else process.env.PAYSTACK_SECRET_KEY = prevSecret;
    if (prevBaseUrl === undefined) delete process.env.PAYSTACK_BASE_URL;
    else process.env.PAYSTACK_BASE_URL = prevBaseUrl;
  }
});

test('Paystack verification evaluation rejects currency, reference, amount mismatches and failed statuses', () => {
  const expected = { reference: 'PC-FUND-100', amountKobo: 500000, currency: 'NGN' };

  const wrongCurrency = evaluatePaystackVerificationData(expected, {
    reference: 'PC-FUND-100',
    amount: 500000,
    currency: 'USD',
    status: 'success',
  });
  assert.equal(wrongCurrency.valid, false);
  assert.equal(wrongCurrency.mappedStatus, PaymentStatus.FAILED);

  const wrongAmount = evaluatePaystackVerificationData(expected, {
    reference: 'PC-FUND-100',
    amount: 100000,
    currency: 'NGN',
    status: 'success',
  });
  assert.equal(wrongAmount.valid, false);
  assert.equal(wrongAmount.mappedStatus, PaymentStatus.FAILED);

  const wrongRef = evaluatePaystackVerificationData(expected, {
    reference: 'PC-FUND-999',
    amount: 500000,
    currency: 'NGN',
    status: 'success',
  });
  assert.equal(wrongRef.valid, false);

  const failedStatus = evaluatePaystackVerificationData(expected, {
    reference: 'PC-FUND-100',
    amount: 500000,
    currency: 'NGN',
    status: 'failed',
    gateway_response: 'Declined',
  });
  assert.equal(failedStatus.mappedStatus, PaymentStatus.FAILED);

  const abandonedStatus = evaluatePaystackVerificationData(expected, {
    reference: 'PC-FUND-100',
    amount: 500000,
    currency: 'NGN',
    status: 'abandoned',
  });
  assert.equal(abandonedStatus.mappedStatus, PaymentStatus.ABANDONED);

  const ok = evaluatePaystackVerificationData(expected, {
    reference: 'PC-FUND-100',
    amount: 500000,
    fees: 5000,
    currency: 'NGN',
    status: 'success',
    channel: 'bank_transfer',
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.mappedStatus, PaymentStatus.SUCCESSFUL);
  assert.equal(ok.channel, PaymentChannel.PAYSTACK_TRANSFER);
});

test('Paystack HMAC-SHA512 webhook signature verification accepts valid signatures and rejects invalid ones', async () => {
  const secret = 'sk_test_webhook_secret_unit_test';
  const rawBody = JSON.stringify({
    event: 'charge.success',
    data: { id: 987654, reference: 'PC-FUND-100', amount: 250000, currency: 'NGN', status: 'success' },
  });
  const validSignature = crypto
    .createHmac('sha512', secret)
    .update(rawBody, 'utf8')
    .digest('hex');

  assert.equal(verifyPaystackHmacSignature(rawBody, validSignature, secret), true);
  assert.equal(verifyPaystackHmacSignature(rawBody + ' ', validSignature, secret), false);
  assert.equal(verifyPaystackHmacSignature(rawBody, 'deadbeef', secret), false);
  assert.equal(verifyPaystackHmacSignature(rawBody, null, secret), false);

  // Route-level test: invalid signature returns 401 when webhook secret is set
  const prevMode = process.env.PAYMENT_MODE;
  const prevSecret = process.env.PAYSTACK_SECRET_KEY;
  const prevDb = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  process.env.PAYMENT_MODE = 'test';
  process.env.PAYSTACK_SECRET_KEY = secret;

  try {
    const invalidReq = new NextRequest('http://localhost:3000/api/webhooks/paystack', {
      method: 'POST',
      body: rawBody,
      headers: {
        'content-type': 'application/json',
        'x-paystack-signature': '0'.repeat(128),
      },
    });
    const invalidRes = await postPaystackWebhook(invalidReq);
    assert.equal(invalidRes.status, 401);
  } finally {
    if (prevMode === undefined) delete process.env.PAYMENT_MODE;
    else process.env.PAYMENT_MODE = prevMode;
    if (prevSecret === undefined) delete process.env.PAYSTACK_SECRET_KEY;
    else process.env.PAYSTACK_SECRET_KEY = prevSecret;
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
  }
});

test('Double-entry ledger enforces debit=credit balance, reversals, and lifecycle transition locks', () => {
  // Balanced funding entry passes
  const balanced = validateBalancedPostings([
    { walletAccountId: 'clearing-1', direction: LedgerDirection.DEBIT, amountKobo: 250000 },
    { walletAccountId: 'customer-1', direction: LedgerDirection.CREDIT, amountKobo: 250000 },
  ]);
  assert.equal(balanced.totalDebitsKobo, 250000);
  assert.equal(balanced.totalCreditsKobo, 250000);

  // Unbalanced entries fail
  assert.throws(
    () =>
      validateBalancedPostings([
        { walletAccountId: 'clearing-1', direction: LedgerDirection.DEBIT, amountKobo: 250000 },
        { walletAccountId: 'customer-1', direction: LedgerDirection.CREDIT, amountKobo: 249999 },
      ]),
    ApplicationError,
  );

  // Single-leg posting fails
  assert.throws(
    () =>
      validateBalancedPostings([
        { walletAccountId: 'customer-1', direction: LedgerDirection.CREDIT, amountKobo: 10000 },
      ]),
    ApplicationError,
  );

  // Reversal cancels credit cleanly to 0 kobo
  const balanceAfterReversal = calculateAccountBalanceFromEntries([
    { direction: LedgerDirection.CREDIT, amountKobo: 250000 },
    { direction: LedgerDirection.DEBIT, amountKobo: 250000 },
  ]);
  assert.equal(balanceAfterReversal, 0);

  // State machine prevents terminal states from re-crediting
  assert.equal(canTransitionPaymentStatus(PaymentStatus.PENDING, PaymentStatus.SUCCESSFUL), true);
  assert.equal(canTransitionPaymentStatus(PaymentStatus.SUCCESSFUL, PaymentStatus.REVERSED), true);
  assert.equal(canTransitionPaymentStatus(PaymentStatus.FAILED, PaymentStatus.SUCCESSFUL), false);
  assert.equal(canTransitionPaymentStatus(PaymentStatus.REVERSED, PaymentStatus.SUCCESSFUL), false);
});

test('Wallet and admin payment routes enforce authentication, RBAC, and ownership boundaries', async () => {
  const customerCtx: AuthenticatedContext = {
    userId: '11111111-1111-4111-8111-111111111111',
    email: 'buyer@example.ng',
    name: 'Buyer One',
    emailVerified: true,
    role: AccountRole.CUSTOMER,
    status: AccountStatus.ACTIVE,
    resellerApprovalStatus: null,
    sessionId: 'sess-1',
  };

  // Customer cannot access admin payment or reconciliation permissions
  assert.throws(
    () => requirePermission(customerCtx, 'admin:manage_payments'),
    (err: unknown) => err instanceof ApplicationError && err.statusCode === 403,
  );
  assert.throws(
    () => requirePermission(customerCtx, 'admin:reconcile_ledger'),
    (err: unknown) => err instanceof ApplicationError && err.statusCode === 403,
  );

  // Customer cannot inspect another customer's wallet (IDOR)
  assert.throws(
    () => assertResourceOwnerOrAdmin(customerCtx, '99999999-9999-4999-8999-999999999999'),
    (err: unknown) => err instanceof ApplicationError && err.statusCode === 403,
  );

  // Endpoints fail closed when DB is unconfigured (503) rather than exposing mock balances
  const prevDbUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  try {
    const walletRes = await getWallet(new NextRequest('http://localhost:3000/api/wallet'));
    assert.equal(walletRes.status, 503);

    const initRes = await postWalletInit(
      new NextRequest('http://localhost:3000/api/wallet/fund/initialize', {
        method: 'POST',
        body: JSON.stringify({ amountKobo: 50000 }),
      }),
    );
    assert.equal(initRes.status, 503);

    const verifyRes = await postWalletVerify(
      new NextRequest('http://localhost:3000/api/wallet/fund/verify', {
        method: 'POST',
        body: JSON.stringify({ reference: 'PC-FUND-12345' }),
      }),
    );
    assert.equal(verifyRes.status, 503);

    const adminPayRes = await getAdminPayments(
      new NextRequest('http://localhost:3000/api/admin/payments'),
    );
    assert.equal(adminPayRes.status, 503);

    const reconcileRes = await postAdminReconcile(
      new NextRequest('http://localhost:3000/api/admin/reconcile', { method: 'POST' }),
    );
    assert.equal(reconcileRes.status, 503);
  } finally {
    if (prevDbUrl !== undefined) {
      process.env.DATABASE_URL = prevDbUrl;
    }
  }
});
