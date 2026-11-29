'use client';

import { useEffect } from 'react';
import { ErrorBoundaryView } from '@/components/shared/error-boundary-view';

export default function GlobalAppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Error digest intentionally logged only on server/console boundary in Phase 01
    void error;
  }, [error]);

  return (
    <ErrorBoundaryView
      title="Application View Interrupted"
      description="We encountered an unexpected error while rendering this page. Your session remains safe."
      onReset={reset}
    />
  );
}
