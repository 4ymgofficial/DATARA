/**
 * Payments Module (Phase 01 Preview Fixtures & Contracts)
 */

import { PaymentChannel, PaymentStatus, type KoboAmount } from '@/types/domain';

export interface PreviewPaymentRecord {
  readonly id: string;
  readonly reference: string;
  readonly gateway: 'PAYSTACK' | 'INTERNAL_WALLET';
  readonly channel: PaymentChannel;
  readonly amountKobo: KoboAmount;
  readonly feeKobo: KoboAmount;
  readonly status: PaymentStatus;
  readonly createdAt: string;
}

export const PREVIEW_PAYMENTS: readonly PreviewPaymentRecord[] = [
  {
    id: 'pay-demo-01',
    reference: 'PAY-DEMO-44019',
    gateway: 'PAYSTACK',
    channel: PaymentChannel.PAYSTACK_TRANSFER,
    amountKobo: 500000,
    feeKobo: 5000,
    status: PaymentStatus.SUCCESSFUL,
    createdAt: '2026-11-25T10:15:00Z',
  },
  {
    id: 'pay-demo-02',
    reference: 'PAY-DEMO-44020',
    gateway: 'PAYSTACK',
    channel: PaymentChannel.PAYSTACK_CARD,
    amountKobo: 150000,
    feeKobo: 2250,
    status: PaymentStatus.PENDING,
    createdAt: '2026-11-25T16:04:00Z',
  },
  {
    id: 'pay-demo-03',
    reference: 'PAY-DEMO-44021',
    gateway: 'INTERNAL_WALLET',
    channel: PaymentChannel.WALLET,
    amountKobo: 78000,
    feeKobo: 0,
    status: PaymentStatus.REVERSED,
    createdAt: '2026-11-24T11:49:00Z',
  },
];
