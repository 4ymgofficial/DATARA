import { PREVIEW_RESELLER_CUSTOMERS, type PreviewDownstreamCustomer } from '@/modules/resellers';
import { formatDateWAT } from '@/lib/utils/currency';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTable, type TableColumn } from '@/components/ui/data-table';
import { Button } from '@/components/ui/button';

export const metadata = {
  title: 'Customers — Reseller',
};

const columns: readonly TableColumn<PreviewDownstreamCustomer>[] = [
  { key: 'name', header: 'Customer Name', render: (c) => c.name },
  {
    key: 'phone',
    header: 'Phone Number',
    render: (c) => <span className="font-mono text-xs">{c.phone}</span>,
  },
  { key: 'network', header: 'Preferred Network', render: (c) => c.preferredNetwork },
  {
    key: 'orders',
    header: 'Sample Orders',
    align: 'right',
    render: (c) => String(c.totalOrders),
  },
  {
    key: 'lastOrder',
    header: 'Last Activity (WAT)',
    render: (c) => <span className="text-xs text-slate-600">{formatDateWAT(c.lastOrderAt)}</span>,
  },
];

export default function ResellerCustomersPage() {
  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>Reseller Customer Records (Demo Fixtures)</CardTitle>
          <CardDescription>
            Manage downstream retail buyers for repeat bundle fulfilment once Phase 05 launches.
          </CardDescription>
        </div>
        <Button variant="outline" disabled>
          Add Customer (Phase 05)
        </Button>
      </CardHeader>
      <CardContent>
        <DataTable columns={columns} rows={PREVIEW_RESELLER_CUSTOMERS} rowKey={(c) => c.id} />
      </CardContent>
    </Card>
  );
}
