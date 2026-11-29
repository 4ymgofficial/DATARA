import { eq } from 'drizzle-orm';
import { requireReseller } from '@/lib/security/auth-guards';
import { getDbOrNull } from '@/services/database/client';
import { resellerProfiles } from '@/services/database/schema';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField, Input } from '@/components/ui/input';
import { StatusIndicator } from '@/components/ui/status-badge';

export const metadata = {
  title: 'Profile — Reseller',
};

export default async function ResellerProfilePage() {
  const ctx = await requireReseller();
  const db = getDbOrNull();

  const [profile] = db
    ? await db
        .select({
          businessName: resellerProfiles.businessName,
          contactName: resellerProfiles.contactName,
          tierCode: resellerProfiles.tierCode,
          approvalStatus: resellerProfiles.approvalStatus,
        })
        .from(resellerProfiles)
        .where(eq(resellerProfiles.userId, ctx.userId))
        .limit(1)
    : [undefined];

  const approval = profile?.approvalStatus ?? ctx.resellerApprovalStatus ?? 'PENDING';

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <CardTitle>Reseller Business Profile</CardTitle>
          <StatusIndicator
            tone={approval === 'APPROVED' ? 'success' : approval === 'SUSPENDED' ? 'error' : 'warning'}
            label={approval}
          />
        </div>
        <CardDescription>
          Wholesale business identity and administrator-assigned pricing tier from PostgreSQL.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <FormField id="res-biz" label="Registered Business Name">
          <Input id="res-biz" value={profile?.businessName ?? ctx.name} readOnly disabled />
        </FormField>
        <FormField id="res-contact" label="Primary Contact">
          <Input id="res-contact" value={profile?.contactName ?? ctx.name} readOnly disabled />
        </FormField>
        <FormField id="res-email" label="Operations Email">
          <Input id="res-email" value={ctx.email} readOnly disabled />
        </FormField>
        <FormField id="res-tier" label="Price Book Tier">
          <Input id="res-tier" value={profile?.tierCode ?? 'STANDARD'} readOnly disabled />
        </FormField>
      </CardContent>
    </Card>
  );
}
