import type { ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';
import { EmptyState, ErrorState, TableSkeleton } from './data-states';

export interface TableColumn<T> {
  readonly key: string;
  readonly header: string;
  readonly align?: 'left' | 'right';
  readonly render: (row: T) => ReactNode;
}

export interface DataTableProps<T> {
  columns: readonly TableColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  isLoading?: boolean;
  errorMessage?: string | null;
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  isLoading = false,
  errorMessage = null,
  emptyTitle = 'No records available',
  emptyDescription = 'Records matching your criteria will appear here once created.',
  className,
}: DataTableProps<T>) {
  if (isLoading) {
    return <TableSkeleton rows={4} columns={columns.length} />;
  }

  if (errorMessage) {
    return <ErrorState description={errorMessage} />;
  }

  if (rows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div
      className={cn(
        'w-full overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] shadow-[0_1px_2px_0_rgba(16,29,58,0.04)] dark:shadow-[0_1px_3px_0_rgba(0,0,0,0.4)] transition-colors duration-150',
        className,
      )}
    >
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60">
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={cn(
                  'px-4 py-3 text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap',
                  col.align === 'right' && 'text-right',
                )}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/50"
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={cn(
                    'px-4 py-3 text-sm text-[#101D3A] dark:text-slate-100 align-middle',
                    col.align === 'right' && 'text-right font-mono tabular-nums',
                  )}
                >
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
