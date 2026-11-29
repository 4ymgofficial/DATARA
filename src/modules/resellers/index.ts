/**
 * Resellers Module (Phase 01 Preview Fixtures & Contracts)
 */

import type { KoboAmount } from '@/types/domain';

export interface PreviewResellerAccount {
  readonly id: string;
  readonly businessName: string;
  readonly contactName: string;
  readonly tier: 'STANDARD' | 'WHOLESALE_PLUS' | 'ENTERPRISE';
  readonly approvalStatus: 'APPROVED' | 'PENDING' | 'SUSPENDED';
  readonly previewMonthlyVolumeKobo: KoboAmount;
  readonly activeCustomersCount: number;
}

export interface PreviewDownstreamCustomer {
  readonly id: string;
  readonly name: string;
  readonly phone: string;
  readonly preferredNetwork: 'MTN' | 'AIRTEL' | 'GLO' | '9MOBILE';
  readonly totalOrders: number;
  readonly lastOrderAt: string;
}

export const PREVIEW_RESELLERS: readonly PreviewResellerAccount[] = [
  {
    id: 'RES-DEMO-01',
    businessName: 'Kazeem Digital Ventures',
    contactName: 'Kazeem Adeyemi',
    tier: 'WHOLESALE_PLUS',
    approvalStatus: 'APPROVED',
    previewMonthlyVolumeKobo: 48200000,
    activeCustomersCount: 84,
  },
  {
    id: 'RES-DEMO-02',
    businessName: 'Enugu Connect Point',
    contactName: 'Chinedu Nwosu',
    tier: 'STANDARD',
    approvalStatus: 'APPROVED',
    previewMonthlyVolumeKobo: 19450000,
    activeCustomersCount: 31,
  },
  {
    id: 'RES-DEMO-03',
    businessName: 'Kano Data Hub Ltd',
    contactName: 'Ibrahim Musa',
    tier: 'ENTERPRISE',
    approvalStatus: 'PENDING',
    previewMonthlyVolumeKobo: 0,
    activeCustomersCount: 0,
  },
];

export const PREVIEW_RESELLER_CUSTOMERS: readonly PreviewDownstreamCustomer[] = [
  {
    id: 'RC-01',
    name: 'Ngozi Eze',
    phone: '08030001122',
    preferredNetwork: 'MTN',
    totalOrders: 14,
    lastOrderAt: '2026-11-24T16:10:00Z',
  },
  {
    id: 'RC-02',
    name: 'Sadiq Umar',
    phone: '08080002233',
    preferredNetwork: 'AIRTEL',
    totalOrders: 9,
    lastOrderAt: '2026-11-23T10:30:00Z',
  },
  {
    id: 'RC-03',
    name: 'Folake Adewale',
    phone: '08050003344',
    preferredNetwork: 'GLO',
    totalOrders: 6,
    lastOrderAt: '2026-11-21T19:05:00Z',
  },
];
