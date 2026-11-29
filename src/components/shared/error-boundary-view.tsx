'use client';

import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { Button, buttonClassName } from '@/components/ui/button';

export function ErrorBoundaryView({
  title = 'Something went wrong',
  description = 'An unexpected rendering error occurred. Please retry or return to the home page.',
  onReset,
}: {
  title?: string;
  description?: string;
  onReset?: () => void;
}) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-[#DC4545]">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-lg font-semibold text-[#101D3A]">{title}</h2>
        <p className="mt-2 text-sm text-slate-600">{description}</p>
        <div className="mt-6 flex items-center justify-center gap-3">
          {onReset ? (
            <Button variant="primary" onClick={onReset}>
              Try Again
            </Button>
          ) : null}
          <Link href="/" className={buttonClassName({ variant: 'outline' })}>
            Return Home
          </Link>
        </div>
      </div>
    </div>
  );
}
