/**
 * Better Auth Server Instance (PostgreSQL + Drizzle Adapter)
 *
 * Lazily constructs the Better Auth handler so Next.js production builds do not
 * crash when runtime environment variables are not yet supplied.
 */

import crypto from 'node:crypto';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { nextCookies } from 'better-auth/next-js';
import { brandConfig } from '@/config/brand';
import { getDb, getDbOrNull, isDatabaseConfigured } from '@/services/database/client';
import {
  betterAuthDrizzleSchema,
  customerProfiles,
  roleAssignments,
  walletAccounts,
  auditEvents,
} from '@/services/database/schema';
import { sendTransactionalEmail } from '@/services/email/transactional-email';
import { AccountRole } from '@/types/domain';

export class AuthConfigurationError extends Error {
  readonly code: 'DATABASE_NOT_CONFIGURED' | 'AUTH_SECRET_NOT_CONFIGURED';
  readonly statusCode = 503;

  constructor(code: 'DATABASE_NOT_CONFIGURED' | 'AUTH_SECRET_NOT_CONFIGURED', message: string) {
    super(message);
    this.name = 'AuthConfigurationError';
    this.code = code;
  }
}

interface GlobalAuthCache {
  __dataraAuth?: AppAuthInstance;
  __dataraAuthCacheKey?: string;
  __dataraAuthSecret?: string;
}

const globalForAuth = globalThis as unknown as GlobalAuthCache;

export function isAuthSecretConfigured(): boolean {
  const configured = process.env.BETTER_AUTH_SECRET?.trim();
  return Boolean(configured && configured.length >= 32);
}

function resolveAuthSecret(): string {
  const configured = process.env.BETTER_AUTH_SECRET?.trim();
  if (configured && configured.length >= 32) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new AuthConfigurationError(
      'AUTH_SECRET_NOT_CONFIGURED',
      'Authentication secret (BETTER_AUTH_SECRET >= 32 characters) must be configured in the production server environment.',
    );
  }
  if (!globalForAuth.__dataraAuthSecret) {
    globalForAuth.__dataraAuthSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalForAuth.__dataraAuthSecret;
}

function normalizeOriginCandidate(candidate?: string | null, defaultProtocol?: 'https:'): string | null {
  const raw = candidate?.trim();
  if (!raw) return null;
  const withProtocol =
    raw.startsWith('http://') || raw.startsWith('https://')
      ? raw
      : defaultProtocol
        ? `${defaultProtocol}//${raw}`
        : raw;

  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function resolveAuthBaseUrl(): string {
  const candidates: Array<[string | undefined, 'https:' | undefined]> = [
    [process.env.BETTER_AUTH_URL, undefined],
    [process.env.NEXT_PUBLIC_APP_URL, undefined],
    [process.env.APP_URL, undefined],
    [process.env.VERCEL_PROJECT_PRODUCTION_URL, 'https:'],
    [process.env.VERCEL_URL, 'https:'],
  ];

  for (const [candidate, defaultProtocol] of candidates) {
    const origin = normalizeOriginCandidate(candidate, defaultProtocol);
    if (origin) return origin;
  }

  return 'http://localhost:3000';
}

export function resolveTrustedOrigins(baseURL = resolveAuthBaseUrl()): string[] {
  const origins = new Set<string>([
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'https://*.run.app',
    'https://*.vercel.app',
  ]);

  const directOrigin = normalizeOriginCandidate(baseURL);
  if (directOrigin) origins.add(directOrigin);

  const envCandidates: Array<[string | undefined, 'https:' | undefined]> = [
    [process.env.BETTER_AUTH_URL, undefined],
    [process.env.NEXT_PUBLIC_APP_URL, undefined],
    [process.env.APP_URL, undefined],
    [process.env.VERCEL_PROJECT_PRODUCTION_URL, 'https:'],
    [process.env.VERCEL_URL, 'https:'],
  ];

  for (const [candidate, defaultProtocol] of envCandidates) {
    const origin = normalizeOriginCandidate(candidate, defaultProtocol);
    if (origin) origins.add(origin);
  }

  const extraOrigins = process.env.BETTER_AUTH_TRUSTED_ORIGINS?.split(',') ?? [];
  for (const raw of extraOrigins) {
    const origin = normalizeOriginCandidate(raw);
    if (origin) origins.add(origin);
  }

  return Array.from(origins);
}

export function isHttpsDeployment(baseURL = resolveAuthBaseUrl()): boolean {
  return (
    baseURL.startsWith('https://') ||
    process.env.VERCEL === '1' ||
    process.env.VERCEL_ENV === 'production' ||
    process.env.VERCEL_ENV === 'preview'
  );
}

export interface AuthConfigDiagnostics {
  readonly databaseConfigured: boolean;
  readonly authSecretConfigured: boolean;
  readonly authReady: boolean;
  readonly environment: 'production' | 'development';
  readonly baseUrlConfigured: boolean;
  readonly baseUrlIsHttps: boolean;
  readonly cookieSecureMode: boolean;
  readonly cookieSameSite: 'none' | 'lax';
  readonly trustedOriginsCount: number;
}

export function getAuthConfigDiagnostics(): AuthConfigDiagnostics {
  const baseURL = resolveAuthBaseUrl();
  const isHttps = isHttpsDeployment(baseURL);
  const databaseConfigured = isDatabaseConfigured();
  const authSecretConfigured = isAuthSecretConfigured();
  const environment = process.env.NODE_ENV === 'production' ? 'production' : 'development';
  const baseUrlConfigured = Boolean(
    normalizeOriginCandidate(process.env.BETTER_AUTH_URL) ||
      normalizeOriginCandidate(process.env.NEXT_PUBLIC_APP_URL) ||
      normalizeOriginCandidate(process.env.APP_URL) ||
      normalizeOriginCandidate(process.env.VERCEL_PROJECT_PRODUCTION_URL, 'https:') ||
      normalizeOriginCandidate(process.env.VERCEL_URL, 'https:'),
  );

  return {
    databaseConfigured,
    authSecretConfigured,
    authReady: databaseConfigured && (authSecretConfigured || environment !== 'production'),
    environment,
    baseUrlConfigured,
    baseUrlIsHttps: isHttps,
    cookieSecureMode: isHttps,
    cookieSameSite: isHttps ? 'none' : 'lax',
    trustedOriginsCount: resolveTrustedOrigins(baseURL).length,
  };
}

export async function checkRequiredAuthTablesStatus(): Promise<{
  readonly databaseReachable: boolean;
  readonly requiredAuthTablesPresent: boolean;
}> {
  const db = getDbOrNull();
  if (!db) {
    return {
      databaseReachable: false,
      requiredAuthTablesPresent: false,
    };
  }

  try {
    const rows = await db.execute(sql`
      SELECT
        to_regclass('public.users') IS NOT NULL AS has_users,
        to_regclass('public.auth_sessions') IS NOT NULL AS has_auth_sessions,
        to_regclass('public.auth_accounts') IS NOT NULL AS has_auth_accounts,
        to_regclass('public.auth_verifications') IS NOT NULL AS has_auth_verifications,
        to_regclass('public.auth_rate_limits') IS NOT NULL AS has_auth_rate_limits,
        to_regclass('public.customer_profiles') IS NOT NULL AS has_customer_profiles,
        to_regclass('public.role_assignments') IS NOT NULL AS has_role_assignments,
        to_regclass('public.wallet_accounts') IS NOT NULL AS has_wallet_accounts
    `);

    const firstRow = (rows as unknown as Array<Record<string, unknown>>)[0];
    if (!firstRow) {
      return {
        databaseReachable: true,
        requiredAuthTablesPresent: false,
      };
    }

    const allPresent =
      Boolean(firstRow.has_users) &&
      Boolean(firstRow.has_auth_sessions) &&
      Boolean(firstRow.has_auth_accounts) &&
      Boolean(firstRow.has_auth_verifications) &&
      Boolean(firstRow.has_auth_rate_limits) &&
      Boolean(firstRow.has_customer_profiles) &&
      Boolean(firstRow.has_role_assignments) &&
      Boolean(firstRow.has_wallet_accounts);

    return {
      databaseReachable: true,
      requiredAuthTablesPresent: allPresent,
    };
  } catch {
    return {
      databaseReachable: false,
      requiredAuthTablesPresent: false,
    };
  }
}

function splitFullName(fullName?: string | null): { firstName: string; lastName: string } {
  const parts = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  const firstName = parts[0] ?? 'Customer';
  const lastName = parts.slice(1).join(' ') || 'Account';
  return { firstName: firstName.slice(0, 120), lastName: lastName.slice(0, 120) };
}

function createAuthInstance() {
  const db = getDb();
  const baseURL = resolveAuthBaseUrl();
  const isHttps = isHttpsDeployment(baseURL);
  const secret = resolveAuthSecret();

  return betterAuth({
    appName: brandConfig.name,
    baseURL,
    secret,
    trustedOrigins: resolveTrustedOrigins(baseURL),
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: betterAuthDrizzleSchema,
    }),
    user: {
      additionalFields: {
        role: {
          type: 'string',
          required: false,
          defaultValue: AccountRole.CUSTOMER,
          input: false,
        },
        status: {
          type: 'string',
          required: false,
          defaultValue: 'ACTIVE',
          input: false,
        },
        phoneNumber: {
          type: 'string',
          required: false,
          input: false,
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      disableSignUp: false,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      requireEmailVerification: false,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        await sendTransactionalEmail({
          to: user.email,
          subject: `Reset your ${brandConfig.name} password`,
          text: `Use this secure link to reset your password: ${url}`,
        });
      },
    },
    emailVerification: {
      sendOnSignUp: false,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }) => {
        await sendTransactionalEmail({
          to: user.email,
          subject: `Verify your ${brandConfig.name} email address`,
          text: `Verify your email address by opening: ${url}`,
        });
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 days
      updateAge: 60 * 60 * 24, // Refresh daily
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 30,
      storage: 'database',
      customRules: {
        '/sign-in/email': { window: 60, max: 10 },
        '/sign-up/email': { window: 60, max: 5 },
        '/request-password-reset': { window: 300, max: 5 },
        '/reset-password': { window: 300, max: 5 },
      },
    },
    advanced: {
      database: {
        generateId: 'uuid',
      },
      trustedProxyHeaders: true,
      useSecureCookies: isHttps,
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: isHttps ? 'none' : 'lax',
        secure: isHttps,
        partitioned: isHttps,
        path: '/',
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            // Security guarantee: any public registration is forced to CUSTOMER role.
            return {
              data: {
                ...user,
                role: AccountRole.CUSTOMER,
                status: 'ACTIVE',
              },
            };
          },
          after: async (createdUser) => {
            const { firstName, lastName } = splitFullName(createdUser.name);
            await db.transaction(async (tx) => {
              await tx
                .insert(customerProfiles)
                .values({
                  userId: createdUser.id,
                  firstName,
                  lastName,
                })
                .onConflictDoNothing();

              const [existingRole] = await tx
                .select({ id: roleAssignments.id })
                .from(roleAssignments)
                .where(
                  and(
                    eq(roleAssignments.userId, createdUser.id),
                    eq(roleAssignments.role, AccountRole.CUSTOMER),
                    isNull(roleAssignments.revokedAt),
                  ),
                )
                .limit(1);

              if (!existingRole) {
                await tx.insert(roleAssignments).values({
                  userId: createdUser.id,
                  role: AccountRole.CUSTOMER,
                });
              }

              await tx
                .insert(walletAccounts)
                .values({
                  ownerUserId: createdUser.id,
                  accountType: 'CUSTOMER_WALLET',
                  systemKey: `USER:${createdUser.id}:CUSTOMER_WALLET`,
                  currency: 'NGN',
                  cachedBalanceKobo: 0,
                })
                .onConflictDoNothing();

              await tx.insert(auditEvents).values({
                actorUserId: createdUser.id,
                actorRole: AccountRole.CUSTOMER,
                action: 'USER_REGISTERED',
                resourceType: 'User',
                resourceId: createdUser.id,
                metadata: { role: AccountRole.CUSTOMER },
              });
            });
          },
        },
      },
    },
    plugins: [nextCookies()],
  });
}

export type AppAuthInstance = ReturnType<typeof createAuthInstance>;

export function getAuth(): AppAuthInstance {
  if (!isDatabaseConfigured()) {
    throw new AuthConfigurationError(
      'DATABASE_NOT_CONFIGURED',
      'Authentication requires a configured PostgreSQL DATABASE_URL.',
    );
  }
  const baseURL = resolveAuthBaseUrl();
  const cacheKey = [
    process.env.NODE_ENV ?? 'development',
    baseURL,
    isHttpsDeployment(baseURL) ? 'https' : 'http',
    isAuthSecretConfigured() ? 'env-secret' : 'dev-secret',
  ].join('|');

  if (!globalForAuth.__dataraAuth || globalForAuth.__dataraAuthCacheKey !== cacheKey) {
    globalForAuth.__dataraAuth = createAuthInstance();
    globalForAuth.__dataraAuthCacheKey = cacheKey;
  }
  return globalForAuth.__dataraAuth;
}
