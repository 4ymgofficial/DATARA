/**
 * Phase 02 Authentication, Password Security, Rate Limiting & RBAC Tests
 *
 * Note on test boundaries: PostgreSQL is not provisioned in the build sandbox,
 * so DB-backed registration/login/session persistence is verified via:
 * - Real cryptographic password hashing/verification (better-auth/crypto)
 * - Real Zod schemas, rate limiter, middleware cookie guard, and API route handlers
 * - Pure unit checks on RBAC, portal approval gating, IDOR prevention, and fail-closed DB absence
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { hashPassword, verifyPassword } from 'better-auth/crypto';
import {
  forgotPasswordSchema,
  loginInputSchema,
  registerInputSchema,
  resellerApprovalSchema,
  resetPasswordSchema,
} from '../src/lib/validation/schemas';
import { canAccessPortal, hasPermission, resolveHomeRouteForRole } from '../src/lib/security/rbac';
import { assertResourceOwnerOrAdmin, requirePermission, type AuthenticatedContext } from '../src/lib/security/auth-guards';
import { ApplicationError } from '../src/lib/security/errors';
import {
  checkSlidingWindowRateLimit,
  clearRateLimitBucketsForTest,
} from '../src/lib/security/rate-limit';
import { maskIpAddress } from '../src/lib/security/audit';
import { middleware } from '../src/middleware';
import { GET as getCapabilities } from '../src/app/api/auth/capabilities/route';
import { GET as getSessionRole } from '../src/app/api/auth/session-role/route';
import { GET as getCustomerMe } from '../src/app/api/customer/me/route';
import { GET as getResellerCustomers } from '../src/app/api/reseller/customers/route';
import { GET as getAdminResellers } from '../src/app/api/admin/resellers/route';
import { POST as postAuthCatchAll } from '../src/app/api/auth/[...all]/route';
import {
  getAuth,
  getAuthConfigDiagnostics,
  isHttpsDeployment,
  resolveAuthBaseUrl,
  resolveTrustedOrigins,
} from '../src/lib/auth/auth';
import { AccountRole, AccountStatus } from '../src/types/domain';

test('Registration validation enforces strong password policy and terms acceptance', () => {
  const valid = registerInputSchema.safeParse({
    fullName: 'Adaeze Okafor',
    email: 'adaeze@example.ng',
    password: 'StrongPassword1',
    confirmPassword: 'StrongPassword1',
    acceptedTerms: true,
  });
  assert.equal(valid.success, true);

  const weakPassword = registerInputSchema.safeParse({
    fullName: 'Adaeze Okafor',
    email: 'adaeze@example.ng',
    password: 'weak',
    confirmPassword: 'weak',
    acceptedTerms: true,
  });
  assert.equal(weakPassword.success, false);

  const mismatch = registerInputSchema.safeParse({
    fullName: 'Adaeze Okafor',
    email: 'adaeze@example.ng',
    password: 'StrongPassword1',
    confirmPassword: 'DifferentPassword1',
    acceptedTerms: true,
  });
  assert.equal(mismatch.success, false);

  const withoutTerms = registerInputSchema.safeParse({
    fullName: 'Adaeze Okafor',
    email: 'adaeze@example.ng',
    password: 'StrongPassword1',
    confirmPassword: 'StrongPassword1',
    acceptedTerms: false,
  });
  assert.equal(withoutTerms.success, false);

  // Public registration schema does not accept a role field for privilege escalation
  assert.equal('role' in (registerInputSchema.shape as Record<string, unknown>), false);
});

test('Login, password reset, and reseller approval schemas validate correctly', () => {
  assert.equal(
    loginInputSchema.safeParse({
      email: 'user@example.ng',
      password: 'AnyPassword1',
      rememberMe: true,
    }).success,
    true,
  );
  assert.equal(forgotPasswordSchema.safeParse({ email: 'not-an-email' }).success, false);
  assert.equal(
    resetPasswordSchema.safeParse({
      token: 'valid-reset-token-123456',
      newPassword: 'UpdatedPassword1',
      confirmPassword: 'UpdatedPassword1',
    }).success,
    true,
  );
  assert.equal(
    resellerApprovalSchema.safeParse({ approvalStatus: 'APPROVED', tierCode: 'WHOLESALE_PLUS' })
      .success,
    true,
  );
  assert.equal(resellerApprovalSchema.safeParse({ approvalStatus: 'ADMIN' }).success, false);
});

test('Adaptive password hashing verifies valid credentials and rejects wrong passwords', async () => {
  const hash = await hashPassword('ConnectSecure99');
  assert.notEqual(hash, 'ConnectSecure99');
  assert.equal(await verifyPassword({ hash, password: 'ConnectSecure99' }), true);
  assert.equal(await verifyPassword({ hash, password: 'WrongPassword99' }), false);
});

test('RBAC isolates Customer, pending/approved Reseller, and Admin access', () => {
  assert.equal(resolveHomeRouteForRole(AccountRole.CUSTOMER), '/dashboard');
  assert.equal(resolveHomeRouteForRole(AccountRole.RESELLER), '/reseller');
  assert.equal(resolveHomeRouteForRole(AccountRole.ADMIN), '/admin');

  // Portal isolation
  assert.equal(canAccessPortal(AccountRole.CUSTOMER, 'customer'), true);
  assert.equal(canAccessPortal(AccountRole.CUSTOMER, 'reseller', 'APPROVED'), false);
  assert.equal(canAccessPortal(AccountRole.CUSTOMER, 'admin'), false);

  // Reseller admin approval gate
  assert.equal(canAccessPortal(AccountRole.RESELLER, 'reseller', 'PENDING'), false);
  assert.equal(canAccessPortal(AccountRole.RESELLER, 'reseller', 'SUSPENDED'), false);
  assert.equal(canAccessPortal(AccountRole.RESELLER, 'reseller', 'APPROVED'), true);
  assert.equal(canAccessPortal(AccountRole.RESELLER, 'admin'), false);

  // Admin portal isolation
  assert.equal(canAccessPortal(AccountRole.ADMIN, 'admin'), true);
  assert.equal(canAccessPortal(AccountRole.ADMIN, 'customer'), false);

  // Permission enforcement
  assert.equal(hasPermission(AccountRole.RESELLER, 'reseller:manage_customers'), true);
  assert.equal(hasPermission(AccountRole.RESELLER, 'admin:manage_resellers'), false);
  assert.equal(hasPermission(AccountRole.ADMIN, 'admin:manage_resellers'), true);
});

test('IDOR and permission guards block unauthorized cross-account access', () => {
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

  const adminCtx: AuthenticatedContext = {
    ...customerCtx,
    userId: '22222222-2222-4222-8222-222222222222',
    role: AccountRole.ADMIN,
  };

  assert.doesNotThrow(() => assertResourceOwnerOrAdmin(customerCtx, customerCtx.userId));
  assert.throws(
    () => assertResourceOwnerOrAdmin(customerCtx, '99999999-9999-4999-8999-999999999999'),
    (err: unknown) => err instanceof ApplicationError && err.statusCode === 403,
  );
  assert.doesNotThrow(() => assertResourceOwnerOrAdmin(adminCtx, customerCtx.userId));

  assert.throws(
    () => requirePermission(customerCtx, 'admin:manage_users'),
    (err: unknown) => err instanceof ApplicationError && err.statusCode === 403,
  );
});

test('Sliding-window auth rate limiter enforces request caps and masks IPs', () => {
  clearRateLimitBucketsForTest();

  for (let i = 0; i < 3; i++) {
    const attempt = checkSlidingWindowRateLimit('test:login:ip', {
      maxRequests: 3,
      windowMs: 60_000,
    });
    assert.equal(attempt.allowed, true);
  }

  const blocked = checkSlidingWindowRateLimit('test:login:ip', {
    maxRequests: 3,
    windowMs: 60_000,
  });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);

  assert.equal(maskIpAddress('102.89.45.123'), '102.89.45.0');
  assert.equal(maskIpAddress(null), null);
});

test('Middleware redirects unauthenticated portal requests to /login with callbackUrl', () => {
  for (const target of ['/dashboard', '/reseller/customers', '/admin/resellers']) {
    const req = new NextRequest(`http://localhost:3000${target}`);
    const res = middleware(req);
    assert.equal(res.status, 307);
    const location = res.headers.get('location');
    assert.ok(location?.includes('/login'));
    assert.ok(location?.includes(`callbackUrl=${encodeURIComponent(target)}`));
  }

  const publicReq = new NextRequest('http://localhost:3000/services');
  const publicRes = middleware(publicReq);
  assert.equal(publicRes.status, 200);
});

test('Protected API routes and Better Auth handler fail closed when database is unconfigured', async () => {
  const prevDbUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;

  try {
    const capRes = await getCapabilities();
    assert.equal(capRes.status, 200);
    const capJson = await capRes.json();
    assert.equal(capJson.data.databaseConfigured, false);

    const sessionRoleReq = new NextRequest('http://localhost:3000/api/auth/session-role');
    const sessionRoleRes = await getSessionRole(sessionRoleReq);
    assert.equal(sessionRoleRes.status, 401);

    const authReq = new NextRequest('http://localhost:3000/api/auth/sign-in/email', {
      method: 'POST',
    });
    const authRes = await postAuthCatchAll(authReq);
    assert.equal(authRes.status, 503);

    const customerRes = await getCustomerMe(
      new NextRequest('http://localhost:3000/api/customer/me'),
    );
    assert.equal(customerRes.status, 503);

    const resellerRes = await getResellerCustomers(
      new NextRequest('http://localhost:3000/api/reseller/customers'),
    );
    assert.equal(resellerRes.status, 503);

    const adminRes = await getAdminResellers(
      new NextRequest('http://localhost:3000/api/admin/resellers'),
    );
    assert.equal(adminRes.status, 503);
  } finally {
    if (prevDbUrl !== undefined) {
      process.env.DATABASE_URL = prevDbUrl;
    }
  }
});

test('Production auth fails closed with 503 when BETTER_AUTH_SECRET is missing or too short', async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevDbUrl = process.env.DATABASE_URL;
  const prevSecret = process.env.BETTER_AUTH_SECRET;
  const mutableEnv = process.env as Record<string, string | undefined>;

  mutableEnv.NODE_ENV = 'production';
  mutableEnv.DATABASE_URL = 'postgresql://user:pass@localhost:5432/datara';
  mutableEnv.BETTER_AUTH_SECRET = 'too-short';

  try {
    const diagnostics = getAuthConfigDiagnostics();
    assert.equal(diagnostics.authSecretConfigured, false);
    assert.equal(diagnostics.authReady, false);

    assert.throws(() => getAuth(), /BETTER_AUTH_SECRET/);

    const authReq = new NextRequest('https://datara.vercel.app/api/auth/sign-in/email', {
      method: 'POST',
    });
    const authRes = await postAuthCatchAll(authReq);
    assert.equal(authRes.status, 503);
    const body = await authRes.json();
    assert.equal(body.ok, false);
    assert.equal(body.error.code, 'AUTH_SECRET_NOT_CONFIGURED');

    mutableEnv.BETTER_AUTH_SECRET = 'a'.repeat(32);
    const validDiag = getAuthConfigDiagnostics();
    assert.equal(validDiag.authSecretConfigured, true);
    assert.equal(validDiag.authReady, true);
  } finally {
    if (prevNodeEnv !== undefined) mutableEnv.NODE_ENV = prevNodeEnv;
    else delete mutableEnv.NODE_ENV;
    if (prevDbUrl !== undefined) mutableEnv.DATABASE_URL = prevDbUrl;
    else delete mutableEnv.DATABASE_URL;
    if (prevSecret !== undefined) mutableEnv.BETTER_AUTH_SECRET = prevSecret;
    else delete mutableEnv.BETTER_AUTH_SECRET;
  }
});

test('Vercel production URLs, trusted origins, and HTTPS cookie flags resolve safely', () => {
  const keys = [
    'BETTER_AUTH_URL',
    'NEXT_PUBLIC_APP_URL',
    'APP_URL',
    'VERCEL_PROJECT_PRODUCTION_URL',
    'VERCEL_URL',
    'VERCEL',
    'VERCEL_ENV',
    'BETTER_AUTH_TRUSTED_ORIGINS',
  ] as const;
  const saved: Record<string, string | undefined> = {};
  for (const k of keys) saved[k] = process.env[k];

  try {
    for (const k of keys) delete process.env[k];
    assert.equal(resolveAuthBaseUrl(), 'http://localhost:3000');
    assert.equal(isHttpsDeployment('http://localhost:3000'), false);

    process.env.VERCEL = '1';
    process.env.VERCEL_PROJECT_PRODUCTION_URL = 'datara-prod.vercel.app';
    process.env.VERCEL_URL = 'datara-preview.vercel.app';
    process.env.BETTER_AUTH_TRUSTED_ORIGINS = 'https://app.datara.ng';

    assert.equal(resolveAuthBaseUrl(), 'https://datara-prod.vercel.app');
    assert.equal(isHttpsDeployment(), true);

    const origins = resolveTrustedOrigins();
    assert.ok(origins.includes('https://*.vercel.app'));
    assert.ok(origins.includes('https://datara-prod.vercel.app'));
    assert.ok(origins.includes('https://datara-preview.vercel.app'));
    assert.ok(origins.includes('https://app.datara.ng'));
    assert.ok(origins.includes('http://localhost:3000'));
  } finally {
    for (const k of keys) {
      if (saved[k] !== undefined) process.env[k] = saved[k];
      else delete process.env[k];
    }
  }
});
