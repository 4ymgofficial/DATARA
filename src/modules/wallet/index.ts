/**
 * Wallet & Double-Entry Ledger Module (Phase 01 Blueprint)
 *
 * IMPORTANT: No live wallet balance or mutable in-memory wallet exists in Phase 01.
 * Production balances are derived from immutable LedgerEntry postings in PostgreSQL.
 */

import { LedgerDirection, type KoboAmount } from '@/types/domain';

export interface PreviewLedgerEntryRow {
  readonly id: string;
  readonly transactionRef: string;
  readonly category: 'WALLET_FUNDING' | 'DATA_PURCHASE' | 'REVERSAL';
  readonly description: string;
  readonly direction: LedgerDirection;
  readonly amountKobo: KoboAmount;
  readonly postedAt: string;
}

export const PREVIEW_LEDGER_ENTRIES: readonly PreviewLedgerEntryRow[] = [
  {
    id: 'ldg-demo-01',
    transactionRef: 'LDG-DEMO-7001',
    category: 'WALLET_FUNDING',
    description: 'Sample bank transfer funding (Demo Fixture)',
    direction: LedgerDirection.CREDIT,
    amountKobo: 500000,
    postedAt: '2026-11-25T10:15:30Z',
  },
  {
    id: 'ldg-demo-02',
    transactionRef: 'LDG-DEMO-7002',
    category: 'DATA_PURCHASE',
    description: 'MTN 2GB SME Monthly — 08030000101 (Demo Fixture)',
    direction: LedgerDirection.DEBIT,
    amountKobo: 62000,
    postedAt: '2026-11-25T14:22:10Z',
  },
  {
    id: 'ldg-demo-03',
    transactionRef: 'LDG-DEMO-7003',
    category: 'REVERSAL',
    description: 'Automatic reversal for failed Glo 3GB order (Demo Fixture)',
    direction: LedgerDirection.CREDIT,
    amountKobo: 78000,
    postedAt: '2026-11-24T11:49:12Z',
  },
];
