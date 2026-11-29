/**
 * Telecom Fulfilment Supplier Interface (Phase 01 Contract)
 *
 * Abstracts upstream Nigerian VTU / data aggregator integrations so supplier
 * switching, failover routing, and idempotency protection are centralized.
 */

import type { FulfilmentStatus, NetworkCode } from '@/types/domain';

export interface FulfilmentDispatchInput {
  readonly orderReference: string;
  readonly idempotencyKey: string;
  readonly network: NetworkCode;
  readonly externalProductCode: string;
  readonly recipientPhone: string;
}

export interface FulfilmentDispatchResult {
  readonly externalReference: string;
  readonly status: FulfilmentStatus;
  readonly message: string;
}

export interface DataFulfilmentProvider {
  readonly supplierCode: string;
  dispatchBundle(input: FulfilmentDispatchInput): Promise<FulfilmentDispatchResult>;
  queryOrderStatus(externalReference: string): Promise<FulfilmentDispatchResult>;
}

export class UnconfiguredFulfilmentProvider implements DataFulfilmentProvider {
  readonly supplierCode = 'UNCONFIGURED_PHASE_01';

  async dispatchBundle(): Promise<FulfilmentDispatchResult> {
    throw new Error('Supplier fulfilment integration is scheduled for Phase 05.');
  }

  async queryOrderStatus(): Promise<FulfilmentDispatchResult> {
    throw new Error('Supplier status querying is scheduled for Phase 05.');
  }
}
