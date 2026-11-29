/**
 * VTUGATE Aggregator Adapter (Phase 05)
 *
 * Official Documentation: https://api.vtugate.com/v2/docs
 * Authentication: Token auth header
 */

import type {
  StandardisedSupplierAdapter,
  SupplierMetaInfo,
  SupplierBalanceResult,
  SupplierProductItem,
  SupplierDispatchInput,
  SupplierDispatchResult,
  SupplierStatusQueryResponse,
} from './base.adapter';
import { NetworkCode, FulfilmentStatus, ServiceCategory } from '@/types/domain';

export class VtuGateAdapter implements StandardisedSupplierAdapter {
  readonly meta: SupplierMetaInfo = {
    code: 'VTUGATE',
    name: 'VTUGATE Enterprise Gateway',
    apiBaseUrl: 'https://api.vtugate.com',
    docsUrl: 'https://vtugate.com/docs',
    sandboxAvailable: true,
    isTemplateOnly: true,
    isLiveCapable: false,
    supportedNetworks: [NetworkCode.MTN, NetworkCode.AIRTEL, NetworkCode.GLO, NetworkCode.NINE_MOBILE],
    supportedServices: [ServiceCategory.DATA],
  };

  async authenticateCredentials(_credentials: Record<string, string>): Promise<boolean> {
    return false;
  }

  async verifyConnection(): Promise<{ reachable: boolean; latencyMs: number; message: string }> {
    return {
      reachable: false,
      latencyMs: 0,
      message: 'VTUGATE adapter is a template. No live connection test was performed.',
    };
  }

  async getAccountBalance(): Promise<SupplierBalanceResult> {
    throw new Error('Live supplier balance is unavailable for a template adapter.');
  }

  async fetchRemoteCatalogue(): Promise<readonly SupplierProductItem[]> {
    return [];
  }

  async dispatchBundle(input: SupplierDispatchInput): Promise<SupplierDispatchResult> {
    const start = Date.now();
    if (!input.sandboxMode) {
      return {
        externalReference: '',
        status: FulfilmentStatus.FAILED,
        outcomeCategory: 'REJECTED',
        responseTimeMs: Math.max(5, Date.now() - start),
        message: 'VTUGATE adapter is template-only; live customer telecom fulfilment is blocked until verified credentials and official API integration are configured.',
        rawResponse: { code: 'LIVE_INTEGRATION_UNAVAILABLE', sandboxOnly: true },
      };
    }

    const externalReference = `SBX-VTU-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const responseTimeMs = Date.now() - start;

    return {
      externalReference,
      status: FulfilmentStatus.SUCCEEDED,
      outcomeCategory: 'SUCCESS',
      responseTimeMs: Math.max(20, responseTimeMs),
      message: `[Sandbox] Simulated fulfilment of ${input.externalProductCode} to ${input.recipientPhone} via VTUGATE template.`,
      rawResponse: { code: 'SUCCESS', mode: 'SANDBOX_SIMULATION', ref: externalReference },
    };
  }

  async queryTransactionStatus(externalReference: string): Promise<SupplierStatusQueryResponse> {
    return {
      externalReference,
      status: FulfilmentStatus.UNKNOWN,
      outcomeCategory: 'UNKNOWN',
      providerMessage: 'Transaction status is unknown; this template cannot query a supplier.',
      rawResponse: { mode: 'TEMPLATE', status: 'UNKNOWN' },
    };
  }
}
