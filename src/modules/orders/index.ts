/**
 * Orders Module (Phase 01 Preview Fixtures & State Machine Reference)
 */

import { NetworkCode, OrderStatus, PaymentChannel, type KoboAmount } from '@/types/domain';

export interface PreviewOrderRecord {
  readonly id: string;
  readonly reference: string;
  readonly network: NetworkCode;
  readonly bundleName: string;
  readonly recipientPhone: string;
  readonly amountKobo: KoboAmount;
  readonly channel: PaymentChannel;
  readonly status: OrderStatus;
  readonly createdAt: string;
}

export const PREVIEW_ORDERS: readonly PreviewOrderRecord[] = [
  {
    id: 'ord-preview-101',
    reference: 'ORD-DEMO-90124',
    network: NetworkCode.MTN,
    bundleName: 'MTN 2GB SME Monthly',
    recipientPhone: '08030000101',
    amountKobo: 62000,
    channel: PaymentChannel.WALLET,
    status: OrderStatus.COMPLETED,
    createdAt: '2026-11-25T14:22:00Z',
  },
  {
    id: 'ord-preview-102',
    reference: 'ORD-DEMO-90125',
    network: NetworkCode.AIRTEL,
    bundleName: 'Airtel 5GB Corporate Data',
    recipientPhone: '08020000204',
    amountKobo: 150000,
    channel: PaymentChannel.PAYSTACK_TRANSFER,
    status: OrderStatus.PROCESSING_FULFILMENT,
    createdAt: '2026-11-25T16:05:00Z',
  },
  {
    id: 'ord-preview-103',
    reference: 'ORD-DEMO-90126',
    network: NetworkCode.GLO,
    bundleName: 'Glo 3GB Corporate Gifting',
    recipientPhone: '08050000319',
    amountKobo: 78000,
    channel: PaymentChannel.WALLET,
    status: OrderStatus.FAILED,
    createdAt: '2026-11-24T11:48:00Z',
  },
  {
    id: 'ord-preview-104',
    reference: 'ORD-DEMO-90127',
    network: NetworkCode.NINE_MOBILE,
    bundleName: '9mobile 2GB Corporate Data',
    recipientPhone: '08090000441',
    amountKobo: 48000,
    channel: PaymentChannel.PAYSTACK_CARD,
    status: OrderStatus.COMPLETED,
    createdAt: '2026-11-23T09:12:00Z',
  },
];
