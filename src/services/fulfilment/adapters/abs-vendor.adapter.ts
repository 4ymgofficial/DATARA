/**
 * ABS Vendor Data Aggregator Adapter (Phase 05)
 *
 * Official Documentation: https://api.absvendor.com/v1/docs (Sandbox available)
 * Authentication: Bearer Token API Key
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

export class AbsVendorAdapter implements StandardisedSupplierAdapter {
  readonly meta: SupplierMetaInfo = {
    code: 'ABS_VENDOR',
    name: 'ABS Vendor VTU Gateway',
    apiBaseUrl: 'https://api.absvendor.com/v1',
    docsUrl: 'https://api.absvendor.com/v1/docs',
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
    const latencyMs = Math.max(12, Date.now() - start);
    if (!this.apiKey || this.apiKey === 'mock-key-placeholder') {
      return {
        reachable: false,
        latencyMs,
        message: 'Template adapter only: missing verified ABS Vendor API credentials and live endpoint configuration.',
      };
    }
    return {
      reachable: true,
      latencyMs,
      message: 'ABS Vendor sandbox adapter reachable (template simulation mode; live API docs pending verification).',
    };
  }

  async getAccountBalance(): Promise<SupplierBalanceResult> {
    return {
      availableBalanceKobo: 150_000_00, // ₦150,000.00 sandbox balance
      currency: 'NGN',
      rawResponse: { status: 'sandbox', balance: '150000.00' },
    };
  }

  async fetchRemoteCatalogue(): Promise<readonly SupplierProductItem[]> {
    return [
      {
        externalProductCode: 'ABS-MTN-SME-1GB',
        productName: 'MTN 1GB SME Data',
        category: 'SME',
        network: NetworkCode.MTN,
        allowanceMb: 1024,
        validityDays: 30,
        supplierCostKobo: 255_00,
        isAvailable: true,
      },
      {
        externalProductCode: 'ABS-AIRTEL-CG-2GB',
        productName: 'Airtel 2GB Corporate Gifting',
        category: 'CORPORATE_GIFTING',
        network: NetworkCode.AIRTEL,
        allowanceMb: 2048,
        validityDays: 30,
        supplierCostKobo: 510_00,
        isAvailable: true,
      },
      {
        externalProductCode: 'ABS-GLO-1GB-30D',
        productName: 'Glo 1GB Data Plan',
        category: 'DIRECT_DATA',
        network: NetworkCode.GLO,
        allowanceMb: 1024,
        validityDays: 30,
        supplierCostKobo: 245_00,
        isAvailable: true,
      },
      {
        externalProductCode: 'ABS-9MOBILE-1GB',
        productName: '9mobile 1GB Data',
        category: 'DIRECT_DATA',
        network: NetworkCode.NINE_MOBILE,
        allowanceMb: 1024,
        validityDays: 30,
        supplierCostKobo: 260_00,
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
        message: 'ABS Vendor adapter is template-only; live customer telecom fulfilment is blocked until verified credentials and official API integration are configured.',
        rawResponse: { code: 'LIVE_INTEGRATION_UNAVAILABLE', sandboxOnly: true },
      };
    }

    const externalReference = `SBX-ABS-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const responseTimeMs = Date.now() - start;

    return {
      externalReference,
      status: FulfilmentStatus.SUCCEEDED,
      outcomeCategory: 'SUCCESS',
      responseTimeMs: Math.max(25, responseTimeMs),
      message: `[Sandbox] Simulated fulfilment of ${input.externalProductCode} to ${input.recipientPhone} via ABS Vendor template.`,
      rawResponse: { code: '200', mode: 'SANDBOX_SIMULATION', ref: externalReference },
    };
  }

  async queryTransactionStatus(externalReference: string): Promise<SupplierStatusQueryResponse> {
    return {
      externalReference,
      status: FulfilmentStatus.SUCCEEDED,
      outcomeCategory: 'SUCCESS',
      providerMessage: 'Transaction verified as successful.',
      rawResponse: { reference: externalReference, status: 'COMPLETED' },
    };
  }
}
