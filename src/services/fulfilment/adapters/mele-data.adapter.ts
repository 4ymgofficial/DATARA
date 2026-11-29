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
import { NetworkCode, FulfilmentStatus } from '@/types/domain';

export class MeleDataAdapter implements StandardisedSupplierAdapter {
  readonly meta: SupplierMetaInfo = {
    code: 'MELE_DATA',
    name: 'Mele Data Hub',
    apiBaseUrl: 'https://api.meledata.ng/v1',
    docsUrl: 'https://api.meledata.ng/docs',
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
    const latencyMs = Math.max(15, Date.now() - start);
    if (!this.apiKey || this.apiKey === 'mock-key-placeholder') {
      return {
        reachable: false,
        latencyMs,
        message: 'Template adapter only: missing verified Mele Data API credentials and live endpoint configuration.',
      };
    }
    return {
      reachable: true,
      latencyMs,
      message: 'Mele Data sandbox adapter reachable (template simulation mode; live API docs pending verification).',
    };
  }

  async getAccountBalance(): Promise<SupplierBalanceResult> {
    return {
      availableBalanceKobo: 220_000_00,
      currency: 'NGN',
      rawResponse: { status: 'sandbox', wallet_balance: '220000.00' },
    };
  }

  async fetchRemoteCatalogue(): Promise<readonly SupplierProductItem[]> {
    return [
      {
        externalProductCode: 'MELE-MTN-SME-1GB',
        productName: 'MTN 1GB SME Bundle',
        category: 'SME',
        network: NetworkCode.MTN,
        allowanceMb: 1024,
        validityDays: 30,
        supplierCostKobo: 252_00,
        isAvailable: true,
      },
      {
        externalProductCode: 'MELE-AIRTEL-1GB',
        productName: 'Airtel 1GB Data',
        category: 'DIRECT_DATA',
        network: NetworkCode.AIRTEL,
        allowanceMb: 1024,
        validityDays: 30,
        supplierCostKobo: 258_00,
        isAvailable: true,
      },
      {
        externalProductCode: 'MELE-GLO-2GB',
        productName: 'Glo 2GB Data',
        category: 'DIRECT_DATA',
        network: NetworkCode.GLO,
        allowanceMb: 2048,
        validityDays: 30,
        supplierCostKobo: 490_00,
        isAvailable: true,
      },
      {
        externalProductCode: 'MELE-9MOBILE-2GB',
        productName: '9mobile 2GB Data',
        category: 'DIRECT_DATA',
        network: NetworkCode.NINE_MOBILE,
        allowanceMb: 2048,
        validityDays: 30,
        supplierCostKobo: 520_00,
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
      status: FulfilmentStatus.SUCCEEDED,
      outcomeCategory: 'SUCCESS',
      providerMessage: 'Transaction query confirmed delivered.',
      rawResponse: { tx_ref: externalReference, status: 'DELIVERED' },
    };
  }
}
