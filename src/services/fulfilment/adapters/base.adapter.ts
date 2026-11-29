/**
 * Standardized Supplier Adapter Contract (Phase 05)
 *
 * Normalizes upstream Nigerian VTU / data aggregator APIs into common internal types.
 */

import type { NetworkCode, FulfilmentStatus, KoboAmount, ServiceCategory } from '@/types/domain';

export interface SupplierMetaInfo {
  readonly code: string;
  readonly name: string;
  readonly apiBaseUrl: string | null;
  readonly docsUrl: string | null;
  readonly sandboxAvailable: boolean;
  readonly isTemplateOnly: boolean;
  readonly isLiveCapable: boolean;
  readonly supportedNetworks: readonly NetworkCode[];
  readonly supportedServices: readonly ServiceCategory[];
}

export interface SupplierBalanceResult {
  readonly availableBalanceKobo: KoboAmount;
  readonly currency: 'NGN';
  readonly rawResponse: Record<string, unknown>;
}

export interface SupplierProductItem {
  readonly externalProductCode: string;
  readonly productName: string;
  readonly category: string;
  readonly network: NetworkCode;
  readonly allowanceMb: number;
  readonly validityDays: number;
  readonly supplierCostKobo: KoboAmount | null;
  readonly isAvailable: boolean;
}

export interface SupplierDispatchInput {
  readonly orderReference: string;
  readonly idempotencyKey: string;
  readonly network: NetworkCode;
  readonly externalProductCode: string;
  readonly recipientPhone: string;
  readonly amountKobo: KoboAmount;
  readonly sandboxMode?: boolean;
}

export interface SupplierDispatchResult {
  readonly externalReference: string;
  readonly status: FulfilmentStatus;
  readonly outcomeCategory: 'SUCCESS' | 'REJECTED' | 'PENDING' | 'FAILED' | 'UNKNOWN' | 'TIMEOUT';
  readonly responseTimeMs: number;
  readonly message: string;
  readonly rawResponse: Record<string, unknown>;
}

export interface SupplierStatusQueryResponse {
  readonly externalReference: string;
  readonly status: FulfilmentStatus;
  readonly outcomeCategory: 'SUCCESS' | 'REJECTED' | 'PENDING' | 'FAILED' | 'UNKNOWN' | 'TIMEOUT';
  readonly providerMessage: string;
  readonly rawResponse: Record<string, unknown>;
}

export interface StandardisedSupplierAdapter {
  readonly meta: SupplierMetaInfo;
  authenticateCredentials(credentials: Record<string, string>): Promise<boolean>;
  verifyConnection(): Promise<{ reachable: boolean; latencyMs: number; message: string }>;
  getAccountBalance(): Promise<SupplierBalanceResult>;
  fetchRemoteCatalogue(): Promise<readonly SupplierProductItem[]>;
  dispatchBundle(input: SupplierDispatchInput): Promise<SupplierDispatchResult>;
  queryTransactionStatus(externalReference: string): Promise<SupplierStatusQueryResponse>;
}
