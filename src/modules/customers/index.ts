/**
 * Customers Module (Phase 01 Preview Fixtures & Contracts)
 */

import type { KoboAmount } from '@/types/domain';

export interface PreviewCustomerSummary {
  readonly id: string;
  readonly fullName: string;
  readonly email: string;
  readonly phone: string;
  readonly kycTier: 'TIER_1' | 'TIER_2';
  readonly status: 'ACTIVE' | 'PENDING_VERIFICATION' | 'SUSPENDED';
  readonly previewSpendKobo: KoboAmount;
  readonly joinedAt: string;
}

export const PREVIEW_CUSTOMERS: readonly PreviewCustomerSummary[] = [
  {
    id: 'CUST-DEMO-01',
    fullName: 'Adaeze Okafor',
    email: 'adaeze.preview@example.ng',
    phone: '08030000101',
    kycTier: 'TIER_2',
    status: 'ACTIVE',
    previewSpendKobo: 1450000,
    joinedAt: '2026-10-12T09:15:00Z',
  },
  {
    id: 'CUST-DEMO-02',
    fullName: 'Tunde Bakare',
    email: 'tunde.preview@example.ng',
    phone: '08020000204',
    kycTier: 'TIER_1',
    status: 'ACTIVE',
    previewSpendKobo: 620000,
    joinedAt: '2026-10-28T14:40:00Z',
  },
  {
    id: 'CUST-DEMO-03',
    fullName: 'Zainab Bello',
    email: 'zainab.preview@example.ng',
    phone: '08050000319',
    kycTier: 'TIER_1',
    status: 'PENDING_VERIFICATION',
    previewSpendKobo: 0,
    joinedAt: '2026-11-18T11:05:00Z',
  },
];
