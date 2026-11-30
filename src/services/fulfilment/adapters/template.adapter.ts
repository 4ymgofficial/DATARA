/**
 * Generic Template Supplier Placeholder Adapter
 *
 * Safely represents legacy or unimplemented template-only supplier rows
 * (such as adapter_key = 'TEMPLATE') without crashing admin registry views
 * or fabricating live connection, balance, catalogue, or fulfilment data.
 */

import type {
  StandardisedSupplierAdapter,
  SupplierBalanceResult,
  SupplierDispatchInput,
  SupplierDispatchResult,
  SupplierMetaInfo,
  SupplierProductItem,
  SupplierStatusQueryResponse,
} from './base.adapter';
import { FulfilmentStatus, NetworkCode, ServiceCategory } from '@/types/domain';

export class TemplateSupplierAdapter implements StandardisedSupplierAdapter {
  readonly meta: SupplierMetaInfo;

  constructor(code = 'TEMPLATE', name = 'Template Supplier Slot') {
    this.meta = {
      code,
      name,
      apiBaseUrl: null,
      docsUrl: null,
      sandboxAvailable: false,
      isTemplateOnly: true,
      isLiveCapable: false,
      supportedNetworks: [
        NetworkCode.MTN,
        NetworkCode.AIRTEL,
        NetworkCode.GLO,
        NetworkCode.NINE_MOBILE,
      ],
      supportedServices: [ServiceCategory.DATA],
    };
  }

  async authenticateCredentials(_credentials: Record<string, string>): Promise<boolean> {
    return false;
  }

  async verifyConnection(): Promise<{ reachable: boolean; latencyMs: number; message: string }> {
    return {
      reachable: false,
      latencyMs: 0,
      message: `${this.meta.code} is a template-only supplier slot. No live connection test was performed.`,
    };
  }

  async getAccountBalance(): Promise<SupplierBalanceResult> {
    throw new Error('Live supplier balance is unavailable for a template adapter.');
  }

  async fetchRemoteCatalogue(): Promise<readonly SupplierProductItem[]> {
    return [];
  }

  async dispatchBundle(_input: SupplierDispatchInput): Promise<SupplierDispatchResult> {
    return {
      externalReference: '',
      status: FulfilmentStatus.FAILED,
      outcomeCategory: 'REJECTED',
      responseTimeMs: 5,
      message: `${this.meta.code} is a template-only supplier slot and cannot process orders.`,
      rawResponse: { code: 'TEMPLATE_ONLY', sandboxOnly: false },
    };
  }

  async queryTransactionStatus(externalReference: string): Promise<SupplierStatusQueryResponse> {
    return {
      externalReference,
      status: FulfilmentStatus.UNKNOWN,
      outcomeCategory: 'UNKNOWN',
      providerMessage: 'Transaction status is unknown; this template slot cannot query an upstream supplier.',
      rawResponse: { mode: 'TEMPLATE', status: 'UNKNOWN' },
    };
  }
}
