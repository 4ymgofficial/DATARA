/**
 * Server-Side Authorization Guards (Pages, Server Actions & API Routes)
 *
 * Middleware redirects alone are never relied upon for security.
 * Every protected layout and API handler resolves the live database session,
 * verifies active account status, resolves active RBAC role assignments,
 * and enforces strict role/permission checks.
 */

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { and, eq, isNull } from 'drizzle-orm';
import { getAuth } from '@/lib/auth/auth';
import { getDbOrNull, isDatabaseConfigured } from '@/services/database/client';
import { resellerProfiles, roleAssignments, users } from '@/services/database/schema';
import { ApplicationError } from '@/lib/security/errors';
import { hasPermission, resolveHomeRouteForRole, type Permission } from '@/lib/security/rbac';
import { AccountRole, AccountStatus, type ResellerTierCode } from '@/types/domain';

export interface AuthenticatedContext {
  readonly userId: string;
  readonly email: string;
  readonly name: string;
  readonly emailVerified: boolean;
  readonly role: AccountRole;
  readonly status: AccountStatus;
  readonly resellerApprovalStatus: 'PENDING' | 'APPROVED' | 'SUSPENDED' | null;
  readonly resellerTier?: ResellerTierCode | null;
  readonly sessionId: string;
}

function resolveEffectiveRole(
  userRole: AccountRole,
  activeAssignments: ReadonlyArray<{ role: AccountRole }>,
): AccountRole {
  if (activeAssignments.length === 0) {
    return userRole;
  }
  const assignedRoles = new Set(activeAssignments.map((item) => item.role));
  if (assignedRoles.has(AccountRole.ADMIN) || userRole === AccountRole.ADMIN) {
    return AccountRole.ADMIN;
  }
  if (assignedRoles.has(AccountRole.RESELLER) || userRole === AccountRole.RESELLER) {
    return AccountRole.RESELLER;
  }
  return AccountRole.CUSTOMER;
}

export async function getServerSessionContext(
  requestHeaders?: Headers,
): Promise<AuthenticatedContext | null> {
  if (!isDatabaseConfigured()) {
    return null;
  }

  let sessionResult: Awaited<ReturnType<ReturnType<typeof getAuth>['api']['getSession']>> | null = null;
  try {
    const hdrs = requestHeaders ?? (await headers());
    sessionResult = await getAuth().api.getSession({ headers: hdrs });
  } catch {
    return null;
  }

  if (!sessionResult?.user || !sessionResult?.session) {
    return null;
  }

  const db = getDbOrNull();
  if (!db) {
    return null;
  }

  const [dbUser] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      emailVerified: users.emailVerified,
      role: users.role,
      status: users.status,
    })
    .from(users)
    .where(eq(users.id, sessionResult.user.id))
    .limit(1);

  if (!dbUser || dbUser.status === AccountStatus.SUSPENDED) {
    return null;
  }

  const activeAssignments = await db
    .select({ role: roleAssignments.role })
    .from(roleAssignments)
    .where(and(eq(roleAssignments.userId, dbUser.id), isNull(roleAssignments.revokedAt)));

  const effectiveRole = resolveEffectiveRole(
    dbUser.role as AccountRole,
    activeAssignments.map((row) => ({ role: row.role as AccountRole })),
  );

  let resellerApprovalStatus: 'PENDING' | 'APPROVED' | 'SUSPENDED' | null = null;
  let resellerTier: ResellerTierCode | null = null;
  if (effectiveRole === AccountRole.RESELLER) {
    const [reseller] = await db
      .select({
        approvalStatus: resellerProfiles.approvalStatus,
        tierCode: resellerProfiles.tierCode,
      })
      .from(resellerProfiles)
      .where(eq(resellerProfiles.userId, dbUser.id))
      .limit(1);
    resellerApprovalStatus = reseller?.approvalStatus ?? 'PENDING';
    resellerTier = (reseller?.tierCode as ResellerTierCode | undefined) ?? 'STANDARD';
  }

  return {
    userId: dbUser.id,
    email: dbUser.email,
    name: dbUser.name,
    emailVerified: dbUser.emailVerified,
    role: effectiveRole,
    status: dbUser.status as AccountStatus,
    resellerApprovalStatus,
    resellerTier,
    sessionId: sessionResult.session.id,
  };
}

/**
 * Reusable Page/Layout Guards (Redirect on unauthenticated or wrong-role access)
 */
export async function requireAuthenticatedUser(): Promise<AuthenticatedContext> {
  const ctx = await getServerSessionContext();
  if (!ctx) {
    redirect('/login');
  }
  return ctx;
}

export async function requireCustomer(): Promise<AuthenticatedContext> {
  const ctx = await requireAuthenticatedUser();
  if (ctx.role !== AccountRole.CUSTOMER) {
    redirect(resolveHomeRouteForRole(ctx.role));
  }
  return ctx;
}

export async function requireReseller(options: { requireApproved?: boolean } = {}): Promise<AuthenticatedContext> {
  const ctx = await requireAuthenticatedUser();
  if (ctx.role !== AccountRole.RESELLER) {
    redirect(resolveHomeRouteForRole(ctx.role));
  }
  if (options.requireApproved && ctx.resellerApprovalStatus !== 'APPROVED') {
    redirect('/reseller');
  }
  return ctx;
}

export async function requireAdmin(): Promise<AuthenticatedContext> {
  const ctx = await requireAuthenticatedUser();
  if (ctx.role !== AccountRole.ADMIN) {
    redirect(resolveHomeRouteForRole(ctx.role));
  }
  return ctx;
}

/**
 * Reusable API Route Guards (Throw structured HTTP 401/403 errors)
 */
export async function requireAuthenticatedApiUser(
  requestHeaders: Headers,
): Promise<AuthenticatedContext> {
  if (!isDatabaseConfigured()) {
    throw new ApplicationError(
      'INTERNAL_ERROR',
      'PostgreSQL database is not configured in this environment.',
      503,
    );
  }
  const ctx = await getServerSessionContext(requestHeaders);
  if (!ctx) {
    throw new ApplicationError('UNAUTHORIZED', 'Authentication is required.', 401);
  }
  return ctx;
}

export async function requireCustomerApi(requestHeaders: Headers): Promise<AuthenticatedContext> {
  const ctx = await requireAuthenticatedApiUser(requestHeaders);
  if (ctx.role !== AccountRole.CUSTOMER) {
    throw new ApplicationError('FORBIDDEN', 'Customer account privileges required.', 403);
  }
  return ctx;
}

export async function requireResellerApi(requestHeaders: Headers): Promise<AuthenticatedContext> {
  const ctx = await requireAuthenticatedApiUser(requestHeaders);
  if (ctx.role !== AccountRole.RESELLER) {
    throw new ApplicationError('FORBIDDEN', 'Reseller account privileges required.', 403);
  }
  if (ctx.resellerApprovalStatus !== 'APPROVED') {
    throw new ApplicationError(
      'FORBIDDEN',
      'Reseller account must be approved by an administrator before accessing wholesale endpoints.',
      403,
    );
  }
  return ctx;
}

export async function requireAdminApi(requestHeaders: Headers): Promise<AuthenticatedContext> {
  const ctx = await requireAuthenticatedApiUser(requestHeaders);
  if (ctx.role !== AccountRole.ADMIN) {
    throw new ApplicationError('FORBIDDEN', 'Administrator privileges required.', 403);
  }
  return ctx;
}

export function requirePermission(ctx: AuthenticatedContext, permission: Permission): void {
  if (!hasPermission(ctx.role, permission)) {
    throw new ApplicationError('FORBIDDEN', 'Insufficient permissions for this operation.', 403);
  }
}

export function assertResourceOwnerOrAdmin(
  ctx: AuthenticatedContext,
  resourceOwnerUserId: string,
): void {
  if (ctx.role !== AccountRole.ADMIN && ctx.userId !== resourceOwnerUserId) {
    throw new ApplicationError('FORBIDDEN', 'Access to another user resource is denied.', 403);
  }
}
