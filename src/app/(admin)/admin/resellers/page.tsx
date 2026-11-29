import { desc, eq } from 'drizzle-orm';
import { requireAdmin } from '@/lib/security/auth-guards';
import { getDbOrNull } from '@/services/database/client';
import { resellerProfiles, users } from '@/services/database/schema';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ResellerManagementPanel,
  type AdminResellerRow,
} from '@/components/admin/reseller-management-panel';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Resellers — Admin',
};

export default async function AdminResellersPage() {
  await requireAdmin();
  const db = getDbOrNull();

  const rows: AdminResellerRow[] = db
    ? await db
        .select({
          resellerProfileId: resellerProfiles.id,
          userId: resellerProfiles.userId,
          businessName: resellerProfiles.businessName,
          contactName: resellerProfiles.contactName,
          email: users.email,
          tierCode: resellerProfiles.tierCode,
          approvalStatus: resellerProfiles.approvalStatus,
        })
        .from(resellerProfiles)
        .innerJoin(users, eq(users.id, resellerProfiles.userId))
        .orderBy(desc(resellerProfiles.createdAt))
        .limit(100)
    : [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Wholesale Reseller Governance</CardTitle>
        <CardDescription>
          Approve or suspend wholesale reseller profiles backed by PostgreSQL audit logging.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ResellerManagementPanel initialRows={rows} />
      </CardContent>
    </Card>
  );
}
