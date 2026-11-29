import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/data-states';

export const metadata = {
  title: 'Reports — Admin',
};

export default function AdminReportsPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Reconciliation &amp; Ledger Reports (Placeholder)</CardTitle>
        <CardDescription>
          Daily Paystack settlement reconciliation, supplier cost variance, and double-entry trial
          balance reports.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <EmptyState
          title="Financial reports require live PostgreSQL ledger data"
          description="Trial balance checks and CSV reconciliation exports will be enabled once Phase 03 ledger postings are active."
        />
      </CardContent>
    </Card>
  );
}
