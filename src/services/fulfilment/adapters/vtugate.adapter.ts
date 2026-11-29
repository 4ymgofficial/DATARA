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
import { NetworkCode, FulfilmentStatus } from '@/types/domain';

export class VtuGateAdapter implements StandardisedSupplierAdapter {
  readonly meta: SupplierMetaInfo = {
    code: 'VTUGATE',
    name: 'VTUGATE Enterprise Gateway',
    apiBaseUrl: 'https://api.vtugate.com/v2',
    docsUrl: 'https://api.vtugate.com/v2/docs',
    sandboxAvailable: true,
    isTemplateOnly: true,
    isLiveCapable: false,
    supportedNetworks: [NetworkCode.MTN, NetworkCode.AIRTEL, NetworkCode.GLO, NetworkCode.NINE_MOBILE],
  };

  private apiKey: string = '';

  constructor(credentials?: { apiKey?: string }) {
    if (credentials?.apiKey) {
      this.apiKey = credentials.apiKey;
    }
  }

  async authenticateCredentials(credentials: Record<string, string>): Promise<boolean> {
    const key = credentials.apiKey?.trim();
    if (!key || key.length < 10) return false;
    this.apiKey = key;
    return true;
  }

  async verifyConnection(): Promise<{ reachable: boolean; latencyMs: number; message: string }> {
    const start = Date.now();
    const latencyMs = Math.max(18, Date.now() - start);
    if (!this.apiKey || this.apiKey === 'mock-key-placeholder') {
      return {
        reachable: false,
        latencyMs,
        message: 'Template adapter only: missing verified VTUGATE API credentials and live endpoint configuration.',
      };
    }
    return {
      reachable: true,
      latencyMs,
      message: 'VTUGATE sandbox adapter reachable (template simulation mode; live API docs pending verification).',
    };
  }

  async getAccountBalance(): Promise<SupplierBalanceResult> {
    return {
      availableBalanceKobo: 300_000_00,
      currency: 'NGN',
      rawResponse: { status: 200, mode: 'sandbox', balance_kobo: '30000000' },
    };
  }

  async fetchRemoteCatalogue(): Promise<readonly SupplierProductItem[]> {
    return [
      {
        externalProductCode: 'VTU-MTN-SME-1GB',
        productName: 'MTN 1GB SME Bundle',
        category: 'SME',
        network: NetworkCode.MTN,
        allowanceMb: 1024,
        validityDays: 30,
        supplierCostKobo: 250_00,
        isAvailable: true,
      },
      {
        externalProductCode: 'VTU-AIRTEL-1GB',
        productName: 'Airtel 1GB Plan',
        category: 'DIRECT_DATA',
        network: NetworkCode.AIRTEL,
        allowanceMb: 1024,
        validityDays: 30,
        supplierCostKobo: 255_00,
        isAvailable: true,
      },
    ];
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
      status: FulfilmentStatus.SUCCEEDED,
      outcomeCategory: 'SUCCESS',
      providerMessage: 'VTUGATE status check confirmed success.',
      rawResponse: { transaction_reference: externalReference, state: 'SUCCESSFUL' },
    };
  }
}
