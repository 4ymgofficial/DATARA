import Link from 'next/link';
import { WifiOff } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { buttonClassName } from '@/components/ui/button';

export const metadata = { title: 'Offline — DATARA' };
export default function OfflinePage() {
  return <main className="mx-auto flex min-h-[70vh] max-w-xl items-center px-4 py-10"><Card className="w-full"><CardHeader><div className="mb-2 flex size-12 items-center justify-center rounded-xl bg-muted"><WifiOff aria-hidden="true" /></div><CardTitle>You&apos;re offline</CardTitle><CardDescription>Your private account and wallet data are never stored for offline access. Reconnect to continue securely.</CardDescription></CardHeader><CardContent><Link className={buttonClassName({ variant: 'primary' })} href="/">Try again</Link></CardContent></Card></main>;
}
