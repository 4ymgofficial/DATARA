/**
 * Better Auth Server Instance (PostgreSQL + Drizzle Adapter)
 *
 * Lazily constructs the Better Auth handler so Next.js production builds do not
 * crash when DATABASE_URL is not yet supplied.
 */

import crypto from 'node:crypto';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { nextCookies } from 'better-auth/next-js';
import { brandConfig } from '@/config/brand';
import { getDb, isDatabaseConfigured } from '@/services/database/client';
import {
  betterAuthDrizzleSchema,
  customerProfiles,
  roleAssignments,
  walletAccounts,
  auditEvents,
} from '@/services/database/schema';
import { sendTransactionalEmail } from '@/services/email/transactional-email';
import { AccountRole } from '@/types/domain';

interface GlobalAuthCache {
  __dataraAuth?: AppAuthInstance;
  __dataraAuthSecret?: string;
}

const globalForAuth = globalThis as unknown as GlobalAuthCache;

function resolveAuthSecret(): string {
  const configured = process.env.BETTER_AUTH_SECRET?.trim();
  if (configured && configured.length >= 32) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'BETTER_AUTH_SECRET (>= 32 characters) must be configured in the production server environment.',
    );
  }
  if (!globalForAuth.__dataraAuthSecret) {
    globalForAuth.__dataraAuthSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalForAuth.__dataraAuthSecret;
}

function resolveBaseUrl(): string {
  return (
    process.env.BETTER_AUTH_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.APP_URL?.trim() ||
    'http://localhost:3000'
  );
}

function resolveTrustedOrigins(baseURL: string): string[] {
  const origins = new Set<string>([
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'https://*.run.app',
  ]);
  for (const candidate of [
    baseURL,
    process.env.BETTER_AUTH_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.APP_URL,
  ]) {
    if (candidate?.trim()) {
      try {
        origins.add(new URL(candidate.trim()).origin);
      } catch {
        // ignore invalid URL candidate
      }
    }
  }
  return Array.from(origins);
}

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const firstName = parts[0] ?? 'Customer';
  const lastName = parts.slice(1).join(' ') || 'Account';
  return { firstName: firstName.slice(0, 120), lastName: lastName.slice(0, 120) };
}

function createAuthInstance() {
  const db = getDb();
  const baseURL = resolveBaseUrl();
  const isHttps = baseURL.startsWith('https://') || process.env.NODE_ENV === 'production';

  return betterAuth({
    appName: brandConfig.name,
    baseURL,
    secret: resolveAuthSecret(),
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

              await tx.insert(roleAssignments).values({
                userId: createdUser.id,
                role: AccountRole.CUSTOMER,
              });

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
    throw new Error('Authentication requires a configured PostgreSQL DATABASE_URL.');
  }
  if (!globalForAuth.__dataraAuth) {
    globalForAuth.__dataraAuth = createAuthInstance();
  }
  return globalForAuth.__dataraAuth;
}
