import { desc } from 'drizzle-orm';
import { requireAdmin } from '@/lib/security/auth-guards';
import { getDbOrNull } from '@/services/database/client';
import { users } from '@/services/database/schema';
import { formatDateWAT } from '@/lib/utils/currency';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTable, type TableColumn } from '@/components/ui/data-table';
import { StatusIndicator } from '@/components/ui/status-badge';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Users — Admin',
};

interface AdminUserRow {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: 'CUSTOMER' | 'RESELLER' | 'ADMIN';
  readonly status: 'ACTIVE' | 'SUSPENDED' | 'PENDING_VERIFICATION';
  readonly createdAt: Date;
}

const columns: readonly TableColumn<AdminUserRow>[] = [
  {
    key: 'name',
    header: 'Account',
    render: (u) => (
      <div>
        <p className="font-medium text-[#101D3A]">{u.name}</p>
        <p className="text-xs text-slate-500">{u.email}</p>
      </div>
    ),
  },
  {
    key: 'role',
    header: 'Role',
    render: (u) => <span className="font-mono text-xs font-semibold text-[#101D3A]">{u.role}</span>,
  },
  {
    key: 'status',
    header: 'Status',
    render: (u) => (
      <StatusIndicator
        tone={u.status === 'ACTIVE' ? 'success' : u.status === 'SUSPENDED' ? 'error' : 'warning'}
        label={u.status}
      />
    ),
  },
  {
    key: 'joined',
    header: 'Registered (WAT)',
    render: (u) => <span className="text-xs text-slate-600">{formatDateWAT(u.createdAt.toISOString())}</span>,
  },
];

export default async function AdminUsersPage() {
  await requireAdmin();
  const db = getDbOrNull();

  const rows: AdminUserRow[] = db
    ? await db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          role: users.role,
          status: users.status,
          createdAt: users.createdAt,
        })
        .from(users)
        .orderBy(desc(users.createdAt))
        .limit(100)
    : [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>User Directory</CardTitle>
        <CardDescription>
          Registered customer, reseller, and administrator accounts stored in PostgreSQL.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
            No user records found in PostgreSQL yet.
          </div>
        ) : (
          <DataTable columns={columns} rows={rows} rowKey={(u) => u.id} />
        )}
      </CardContent>
    </Card>
  );
}
