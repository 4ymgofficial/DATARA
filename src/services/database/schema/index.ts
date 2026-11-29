/**
 * Modular Schema Barrel & Better Auth Schema Mapping
 */

export * from './enums';
export * from './auth';
export * from './profiles';
export * from './catalogue';
export * from './commerce';
export * from './operations';
export * from './suppliers';
export * from './phase-08';

import {
  authAccounts,
  authRateLimits,
  authSessions,
  authVerifications,
  users,
} from './auth';

export const betterAuthDrizzleSchema = {
  user: users,
  session: authSessions,
  account: authAccounts,
  verification: authVerifications,
  rateLimit: authRateLimits,
} as const;
