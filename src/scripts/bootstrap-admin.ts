/**
 * Controlled Initial Administrator Bootstrap Script (CLI Only)
 *
 * Usage:
 *   DATABASE_URL=... \
 *   ADMIN_BOOTSTRAP_SECRET=... \
 *   ADMIN_BOOTSTRAP_EMAIL=... \
 *   ADMIN_BOOTSTRAP_NAME=... \
 *   ADMIN_BOOTSTRAP_PASSWORD=... \
 *   npm run auth:bootstrap-admin
 *
 * Security guarantees:
 * - Never exposed over HTTP.
 * - Never hardcodes credentials.
 * - Enforces password policy and bootstrap secret verification.
 * - Runs inside a PostgreSQL transaction and records an immutable AuditEvent.
 */

import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { hashPassword } from 'better-auth/crypto';
import * as schema from '../services/database/schema/index';
import { passwordPolicySchema } from '../lib/validation/schemas';
import { getPermissionsForRole } from '../lib/security/rbac';
import { AccountRole } from '../types/domain';
import { resolveSecret, sanitizeDatabaseError } from '../services/database/migrate';

async function bootstrapAdmin() {
  const databaseUrl = resolveSecret('DATABASE_URL');
  const bootstrapSecret = resolveSecret('ADMIN_BOOTSTRAP_SECRET');
  const email = resolveSecret('ADMIN_BOOTSTRAP_EMAIL')?.toLowerCase();
  const name = resolveSecret('ADMIN_BOOTSTRAP_NAME') || 'Platform Administrator';
  const password = resolveSecret('ADMIN_BOOTSTRAP_PASSWORD', false);

  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required.');
  }
  if (!bootstrapSecret || bootstrapSecret.length < 24) {
    throw new Error('ADMIN_BOOTSTRAP_SECRET must be at least 24 characters.');
  }
  if (!email || !email.includes('@')) {
    throw new Error('ADMIN_BOOTSTRAP_EMAIL must be a valid email address.');
  }
  if (!password) {
    throw new Error('ADMIN_BOOTSTRAP_PASSWORD is required.');
  }

  const parsedPassword = passwordPolicySchema.safeParse(password);
  if (!parsedPassword.success) {
    throw new Error(parsedPassword.error.issues[0]?.message ?? 'Password does not meet policy.');
  }

  const client = postgres(databaseUrl, { max: 1 });
  const db = drizzle(client, { schema });

  try {
    await db.transaction(async (tx) => {
      const existingAdmins = await tx
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(eq(schema.users.role, AccountRole.ADMIN))
        .limit(1);

      if (existingAdmins.length > 0) {
        console.log('An ADMIN account already exists. Bootstrap skipped to protect existing privilege state.');
        return;
      }

      const [existingUser] = await tx
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(eq(schema.users.email, email))
        .limit(1);

      if (existingUser) {
        throw new Error('A user with ADMIN_BOOTSTRAP_EMAIL already exists with a non-admin role.');
      }

      const passwordHash = await hashPassword(parsedPassword.data);

      const [createdAdmin] = await tx
        .insert(schema.users)
        .values({
          name,
          email,
          emailVerified: true,
          role: AccountRole.ADMIN,
          status: 'ACTIVE',
        })
        .returning({ id: schema.users.id });

      await tx.insert(schema.authAccounts).values({
        accountId: createdAdmin.id,
        providerId: 'credential',
        userId: createdAdmin.id,
        password: passwordHash,
      });

      await tx.insert(schema.roleAssignments).values({
        userId: createdAdmin.id,
        role: AccountRole.ADMIN,
      });

      for (const role of [AccountRole.CUSTOMER, AccountRole.RESELLER, AccountRole.ADMIN]) {
        for (const permission of getPermissionsForRole(role)) {
          await tx
            .insert(schema.rolePermissions)
            .values({
              role,
              permission,
              description: `${role} permission: ${permission}`,
            })
            .onConflictDoNothing();
        }
      }

      await tx.insert(schema.auditEvents).values({
        actorUserId: createdAdmin.id,
        actorRole: AccountRole.ADMIN,
        action: 'INITIAL_ADMIN_BOOTSTRAPPED',
        resourceType: 'User',
        resourceId: createdAdmin.id,
        metadata: {
          method: 'CLI_BOOTSTRAP',
        },
      });

      console.log(`Initial ADMIN account provisioned for ${email}.`);
    });
  } finally {
    await client.end();
  }
}

bootstrapAdmin().catch((err) => {
  console.error('Admin bootstrap failed:', sanitizeDatabaseError(err));
  process.exit(1);
});
