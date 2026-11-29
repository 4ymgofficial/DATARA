import { requireAdmin } from '@/lib/security/auth-guards';
import { isDatabaseConfigured } from '@/services/database/client';
import { listAdminSupplierMappings } from '@/services/catalogue/catalogue-service';
import { listAllSuppliersWithHealth } from '@/services/fulfilment/registry';
import { getDb } from '@/services/database/client';
import { supplierReconciliationCases, suppliers } from '@/services/database/schema';
import { desc, eq } from 'drizzle-orm';
import { AdminSuppliersClient } from '@/components/admin/admin-suppliers-client';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Suppliers & Product Mapping — Admin',
};

export default async function AdminSuppliersPage() {
  await requireAdmin();
  const dbReady = isDatabaseConfigured();
  const mappingData = dbReady
    ? await listAdminSupplierMappings()
    : { suppliers: [], bundles: [], mappings: [] };

  const supplierList = dbReady ? await listAllSuppliersWithHealth() : [];

  let reconciliationCases: Array<any> = [];
  if (dbReady) {
    const db = getDb();
    const rows = await db
      .select({
        id: supplierReconciliationCases.id,
        supplierId: supplierReconciliationCases.supplierId,
        supplierCode: suppliers.code,
        internalReference: supplierReconciliationCases.internalReference,
        supplierReference: supplierReconciliationCases.supplierReference,
        outcome: supplierReconciliationCases.outcome,
        reconciliationStatus: supplierReconciliationCases.reconciliationStatus,
        queryAttempts: supplierReconciliationCases.queryAttempts,
        maxQueryAttempts: supplierReconciliationCases.maxQueryAttempts,
        lastProviderMessage: supplierReconciliationCases.lastProviderMessage,
        resolutionNote: supplierReconciliationCases.resolutionNote,
        createdAt: supplierReconciliationCases.createdAt,
      })
      .from(supplierReconciliationCases)
      .leftJoin(suppliers, eq(suppliers.id, supplierReconciliationCases.supplierId))
      .orderBy(desc(supplierReconciliationCases.createdAt))
      .limit(50);

    reconciliationCases = rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  return (
    <AdminSuppliersClient
      databaseConfigured={dbReady}
      initialSuppliers={supplierList}
      initialBundles={mappingData.bundles}
      initialMappings={mappingData.mappings}
      initialReconciliationCases={reconciliationCases}
    />
  );
}
