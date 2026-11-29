/**
 * Role-Based Access Control (RBAC) Matrix
 *
 * Defines server-side permission boundaries enforced across Customer,
 * Reseller, and Admin operations.
 */

import { AccountRole } from '@/types/domain';

export type Permission =
  | 'catalogue:read'
  | 'orders:create_retail'
  | 'orders:create_wholesale'
  | 'orders:read_own'
  | 'orders:read_all'
  | 'wallet:read_own'
  | 'wallet:fund_own'
  | 'reseller:manage_customers'
  | 'reseller:read_analytics'
  | 'admin:manage_users'
  | 'admin:manage_resellers'
  | 'admin:manage_pricing'
  | 'admin:manage_suppliers'
  | 'admin:manage_payments'
  | 'admin:manage_support'
  | 'admin:reconcile_ledger'
  | 'admin:read_audit_logs';

const ROLE_PERMISSIONS: Record<AccountRole, readonly Permission[]> = {
  [AccountRole.CUSTOMER]: [
    'catalogue:read',
    'orders:create_retail',
    'orders:read_own',
    'wallet:read_own',
    'wallet:fund_own',
  ],
  [AccountRole.RESELLER]: [
    'catalogue:read',
    'orders:create_wholesale',
    'orders:read_own',
    'wallet:read_own',
    'wallet:fund_own',
    'reseller:manage_customers',
    'reseller:read_analytics',
  ],
  [AccountRole.ADMIN]: [
    'catalogue:read',
    'orders:read_all',
    'admin:manage_users',
    'admin:manage_resellers',
    'admin:manage_pricing',
    'admin:manage_suppliers',
    'admin:manage_payments',
    'admin:manage_support',
    'admin:reconcile_ledger',
    'admin:read_audit_logs',
  ],
};

export function hasPermission(role: AccountRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function getPermissionsForRole(role: AccountRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}

export function resolveHomeRouteForRole(role: AccountRole): '/dashboard' | '/reseller' | '/admin' {
  switch (role) {
    case AccountRole.ADMIN:
      return '/admin';
    case AccountRole.RESELLER:
      return '/reseller';
    case AccountRole.CUSTOMER:
    default:
      return '/dashboard';
  }
}

export function canAccessPortal(
  role: AccountRole,
  portal: 'customer' | 'reseller' | 'admin',
  resellerApprovalStatus?: 'PENDING' | 'APPROVED' | 'SUSPENDED' | null,
): boolean {
  if (portal === 'customer') return role === AccountRole.CUSTOMER;
  if (portal === 'reseller') {
    return role === AccountRole.RESELLER && resellerApprovalStatus === 'APPROVED';
  }
  return role === AccountRole.ADMIN;
}
