import { requireCustomer } from '@/lib/security/auth-guards';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField, Input } from '@/components/ui/input';
import { StatusIndicator } from '@/components/ui/status-badge';

export const metadata = {
  title: 'Profile — Customer',
};

export default async function CustomerProfilePage() {
  const ctx = await requireCustomer();

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <CardTitle>Personal Profile</CardTitle>
          <StatusIndicator tone="success" label={ctx.status} />
        </div>
        <CardDescription>
          Authenticated account identity loaded from PostgreSQL session verification.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <FormField id="cust-name" label="Full Name">
          <Input id="cust-name" value={ctx.name} readOnly disabled />
        </FormField>
        <FormField id="cust-email" label="Email Address">
          <Input id="cust-email" value={ctx.email} readOnly disabled />
        </FormField>
        <FormField id="cust-role" label="Assigned Role">
          <Input id="cust-role" value={ctx.role} readOnly disabled />
        </FormField>
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
          Email verification status:{' '}
          <span className="font-semibold text-[#101D3A]">
            {ctx.emailVerified ? 'Verified' : 'Pending verification'}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
