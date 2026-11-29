/**
 * Mele Data Aggregator Adapter (Phase 05)
 *
 * Official Documentation: https://api.meledata.ng/docs
 * Authentication: API Key header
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

export class MeleDataAdapter implements StandardisedSupplierAdapter {
  readonly meta: SupplierMetaInfo = {
    code: 'MELE_DATA',
    name: 'Mele Data Hub',
    apiBaseUrl: null,
    docsUrl: null,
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
      message: 'Mele Data adapter is a template. No live connection test was performed.',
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
        message: 'Mele Data adapter is template-only; live customer telecom fulfilment is blocked until verified credentials and official API integration are configured.',
        rawResponse: { status: 'LIVE_INTEGRATION_UNAVAILABLE', sandboxOnly: true },
      };
    }

    const externalReference = `SBX-MELE-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const responseTimeMs = Date.now() - start;

    return {
      externalReference,
      status: FulfilmentStatus.SUCCEEDED,
      outcomeCategory: 'SUCCESS',
      responseTimeMs: Math.max(30, responseTimeMs),
      message: `[Sandbox] Simulated fulfilment of ${input.externalProductCode} to ${input.recipientPhone} via Mele Data template.`,
      rawResponse: { status: 'success', mode: 'SANDBOX_SIMULATION', reference: externalReference },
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
