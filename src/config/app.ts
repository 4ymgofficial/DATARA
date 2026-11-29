/**
 * Application Runtime & Phase Boundary Configuration
 *
 * Explicitly documents active phase capabilities so unimplemented financial,
 * payment, and supplier paths cannot be misconstrued as live.
 */

export const PROJECT_PHASE = 'PHASE_06_PURCHASE_FULFILMENT_SANDBOX' as const;

export interface PhaseCapabilities {
  readonly phase: typeof PROJECT_PHASE;
  readonly phaseLabel: string;
  readonly authEnabled: boolean;
  readonly walletLive: boolean;
  readonly paymentsLive: boolean;
  readonly paymentMode: 'TEST';
  readonly catalogueLive: boolean;
  readonly pricingEngineLive: boolean;
  readonly supplierInfrastructureLive: boolean;
  readonly fulfilmentLive: boolean;
  readonly fulfilmentMode: 'SANDBOX_TEST' | 'LIVE';
}

export const appConfig: PhaseCapabilities = {
  phase: PROJECT_PHASE,
  phaseLabel: 'Phase 06 — Real Data Purchase Engine, Wallet Debit & Fulfilment (Sandbox/Test Mode)',
  authEnabled: true,
  walletLive: true,
  paymentsLive: true,
  paymentMode: 'TEST',
  catalogueLive: true,
  pricingEngineLive: true,
  supplierInfrastructureLive: true,
  fulfilmentLive: false,
  fulfilmentMode: 'SANDBOX_TEST',
} as const;

export interface NigerianNetworkSpec {
  readonly code: 'MTN' | 'AIRTEL' | 'GLO' | '9MOBILE';
  readonly slug: string;
  readonly displayName: string;
  readonly logoRef: string;
  readonly prefixes: readonly string[];
  readonly accentHex: string;
  readonly sortOrder: number;
}

export const SUPPORTED_NETWORKS: readonly NigerianNetworkSpec[] = [
  {
    code: 'MTN',
    slug: 'mtn',
    displayName: 'MTN Nigeria',
    logoRef: 'mno:mtn',
    prefixes: ['0803', '0806', '0703', '0706', '0813', '0816', '0810', '0814', '0903', '0906', '0913', '0916'],
    accentHex: '#F59E0B',
    sortOrder: 1,
  },
  {
    code: 'AIRTEL',
    slug: 'airtel',
    displayName: 'Airtel Nigeria',
    logoRef: 'mno:airtel',
    prefixes: ['0802', '0808', '0708', '0812', '0701', '0902', '0901', '0904', '0907', '0912'],
    accentHex: '#DC4545',
    sortOrder: 2,
  },
  {
    code: 'GLO',
    slug: 'glo',
    displayName: 'Globacom (Glo)',
    logoRef: 'mno:glo',
    prefixes: ['0805', '0807', '0705', '0815', '0811', '0905', '0915'],
    accentHex: '#16A36A',
    sortOrder: 3,
  },
  {
    code: '9MOBILE',
    slug: '9mobile',
    displayName: '9mobile',
    logoRef: 'mno:9mobile',
    prefixes: ['0809', '0818', '0817', '0909', '0908'],
    accentHex: '#0F766E',
    sortOrder: 4,
  },
] as const;

export const DEFAULT_BUNDLE_CATEGORIES = [
  { code: 'SME', name: 'SME Data', description: 'Small and medium enterprise shared data plans.', sortOrder: 1 },
  { code: 'CORPORATE_GIFTING', name: 'Corporate Gifting', description: 'Corporate gifting data allocations.', sortOrder: 2 },
  { code: 'GIFTING', name: 'Gifting', description: 'Standard gifting mobile data bundles.', sortOrder: 3 },
  { code: 'DIRECT_DATA', name: 'Direct Data', description: 'Direct retail carrier data bundles.', sortOrder: 4 },
] as const;

export const PHASE_06_SANDBOX_NOTICE =
  'Sandbox/Test Fulfilment Mode Active: Wallet debits, double-entry ledger postings, smart supplier routing, and refunds execute against PostgreSQL, while upstream telecom suppliers run in simulated sandbox mode until verified live provider credentials are configured.';

export const PHASE_04_PREVIEW_NOTICE = PHASE_06_SANDBOX_NOTICE;
