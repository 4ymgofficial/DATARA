'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { StatusIndicator } from '@/components/ui/status-badge';

export interface AdminResellerRow {
  readonly resellerProfileId: string;
  readonly userId: string;
  readonly businessName: string;
  readonly contactName: string;
  readonly email: string;
  readonly tierCode: string;
  readonly approvalStatus: 'PENDING' | 'APPROVED' | 'SUSPENDED';
}

export function ResellerManagementPanel({ initialRows }: { initialRows: readonly AdminResellerRow[] }) {
  const router = useRouter();
  const [rows, setRows] = useState<readonly AdminResellerRow[]>(initialRows);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleStatusChange = async (
    resellerProfileId: string,
    approvalStatus: 'APPROVED' | 'SUSPENDED',
  ) => {
    setBusyId(resellerProfileId);
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/admin/resellers/${resellerProfileId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalStatus }),
      });
      const payload = await response.json();

      if (!response.ok || !payload?.ok) {
        setErrorMessage(payload?.error?.message ?? 'Unable to update reseller status.');
        return;
      }

      setRows((prev) =>
        prev.map((row) =>
          row.resellerProfileId === resellerProfileId ? { ...row, approvalStatus } : row,
        ),
      );
      router.refresh();
    } catch {
      setErrorMessage('Network error updating reseller approval status.');
    } finally {
      setBusyId(null);
    }
  };

  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
        No reseller partner profiles exist in PostgreSQL yet. Reseller onboarding requests approved
        by administrators will appear here.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {errorMessage ? (
        <p role="alert" className="rounded-lg border border-[#DC4545]/30 bg-red-50 p-3 text-xs text-[#DC4545]">
          {errorMessage}
        </p>
      ) : null}

      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
            <tr>
              <th className="px-4 py-3">Reseller Business</th>
              <th className="px-4 py-3">Tier</th>
              <th className="px-4 py-3">Approval Status</th>
              <th className="px-4 py-3 text-right">Governance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {rows.map((row) => (
              <tr key={row.resellerProfileId}>
                <td className="px-4 py-3">
                  <p className="font-medium text-[#101D3A]">{row.businessName}</p>
                  <p className="text-xs text-slate-500">
                    {row.contactName} · {row.email}
                  </p>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-700">{row.tierCode}</td>
                <td className="px-4 py-3">
                  <StatusIndicator
                    tone={
                      row.approvalStatus === 'APPROVED'
                        ? 'success'
                        : row.approvalStatus === 'SUSPENDED'
                          ? 'error'
                          : 'warning'
                    }
                    label={row.approvalStatus}
                  />
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-2">
                    {row.approvalStatus !== 'APPROVED' ? (
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={busyId === row.resellerProfileId}
                        onClick={() => handleStatusChange(row.resellerProfileId, 'APPROVED')}
                      >
                        Approve
                      </Button>
                    ) : null}
                    {row.approvalStatus !== 'SUSPENDED' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyId === row.resellerProfileId}
                        onClick={() => handleStatusChange(row.resellerProfileId, 'SUSPENDED')}
                      >
                        Suspend
                      </Button>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
