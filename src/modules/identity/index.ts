/**
 * Identity Module (Phase 01 Contract)
 *
 * Defines session shape, authentication boundary types, and future
 * server-side identity verification contracts.
 */

import { AccountRole, AccountStatus } from '@/types/domain';

export interface SessionContext {
  readonly userId: string;
  readonly email: string;
  readonly displayName: string;
  readonly activeRole: AccountRole;
  readonly status: AccountStatus;
  readonly isPreviewSession: true;
}

export const PREVIEW_SESSIONS: Record<AccountRole, SessionContext> = {
  [AccountRole.CUSTOMER]: {
    userId: 'preview-cust-001',
    email: 'adaeze.preview@example.ng',
    displayName: 'Adaeze Okafor',
    activeRole: AccountRole.CUSTOMER,
    status: AccountStatus.ACTIVE,
    isPreviewSession: true,
  },
  [AccountRole.RESELLER]: {
    userId: 'preview-res-001',
    email: 'kazeem.telecoms@example.ng',
    displayName: 'Kazeem Digital Ventures',
    activeRole: AccountRole.RESELLER,
    status: AccountStatus.ACTIVE,
    isPreviewSession: true,
  },
  [AccountRole.ADMIN]: {
    userId: 'preview-adm-001',
    email: 'ops.admin@example.ng',
    displayName: 'Platform Operations',
    activeRole: AccountRole.ADMIN,
    status: AccountStatus.ACTIVE,
    isPreviewSession: true,
  },
};
