/**
 * Administration Module (Phase 01 Audit & Platform Governance Fixtures)
 */

import { AccountRole } from '@/types/domain';

export interface PreviewAuditLogRow {
  readonly id: string;
  readonly actorEmail: string;
  readonly actorRole: AccountRole | 'SYSTEM';
  readonly action: string;
  readonly resource: string;
  readonly createdAt: string;
}

export const PREVIEW_AUDIT_LOGS: readonly PreviewAuditLogRow[] = [
  {
    id: 'aud-demo-01',
    actorEmail: 'ops.admin@example.ng',
    actorRole: AccountRole.ADMIN,
    action: 'PRICE_BOOK_REVIEWED',
    resource: 'PriceBook:PB-RETAIL-NGN',
    createdAt: '2026-11-25T15:30:00Z',
  },
  {
    id: 'aud-demo-02',
    actorEmail: 'ops.admin@example.ng',
    actorRole: AccountRole.ADMIN,
    action: 'RESELLER_TIER_INSPECTED',
    resource: 'Reseller:RES-DEMO-01',
    createdAt: '2026-11-25T12:10:00Z',
  },
  {
    id: 'aud-demo-03',
    actorEmail: 'system@internal',
    actorRole: 'SYSTEM',
    action: 'PHASE_01_BOUNDARY_ENFORCED',
    resource: 'Gateway:PAYSTACK',
    createdAt: '2026-11-25T08:00:00Z',
  },
];
