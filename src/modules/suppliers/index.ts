/**
 * Suppliers Module (Phase 01 Blueprint)
 */

export interface PreviewSupplierAdapter {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly priorityOrder: number;
  readonly status: 'UNCONFIGURED_PHASE_01';
  readonly timeoutMs: number;
}

export const PREVIEW_SUPPLIERS: readonly PreviewSupplierAdapter[] = [
  {
    id: 'sup-primary',
    code: 'AGGREGATOR_PRIMARY',
    name: 'Primary Nigerian Data Aggregator (Adapter Slot)',
    priorityOrder: 1,
    status: 'UNCONFIGURED_PHASE_01',
    timeoutMs: 15000,
  },
  {
    id: 'sup-failover',
    code: 'AGGREGATOR_FAILOVER',
    name: 'Secondary Failover Supplier (Adapter Slot)',
    priorityOrder: 2,
    status: 'UNCONFIGURED_PHASE_01',
    timeoutMs: 15000,
  },
];
