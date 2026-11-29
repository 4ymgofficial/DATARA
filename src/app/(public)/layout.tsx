import type { ReactNode } from 'react';
import { getServerSessionContext } from '@/lib/security/auth-guards';
import { PublicShell } from '@/components/layout/public-shell';

export const dynamic = 'force-dynamic';

export default async function PublicGroupLayout({ children }: { children: ReactNode }) {
  const sessionCtx = await getServerSessionContext();

  return (
    <PublicShell
      sessionRole={sessionCtx?.role ?? 'GUEST'}
      sessionSummary={
        sessionCtx
          ? {
              name: sessionCtx.name,
              role: sessionCtx.role,
            }
          : null
      }
    >
      {children}
    </PublicShell>
  );
}
