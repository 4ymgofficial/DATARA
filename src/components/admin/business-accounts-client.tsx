'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatNairaFromKobo } from '@/lib/utils/currency';

type BusinessRow = { id: string; businessName: string; ownerName: string; contactEmail: string; contactPhone: string; status: string; dailyLimitKobo: number; transactionLimitKobo: number; approvalLimitKobo: number };
const fetcher = async (url: string) => { const response = await fetch(url, { cache: 'no-store' }); const json = await response.json(); if (!response.ok) throw new Error(json.error?.message ?? 'Unable to load business accounts.'); return json.data; };
export function BusinessAccountsClient() {
  const { data, error, mutate } = useSWR<{ accounts: BusinessRow[] }>('/api/admin/business', fetcher);
  const [message, setMessage] = useState(''); const [busy, setBusy] = useState('');
  async function updateLimits(id: string, form: FormData) {
    setBusy(id); setMessage('');
    try { const response = await fetch(`/api/admin/business/${id}/limits`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dailyLimitKobo: Number(form.get('dailyLimitKobo')), transactionLimitKobo: Number(form.get('transactionLimitKobo')), approvalLimitKobo: Number(form.get('approvalLimitKobo')) }) }); const json = await response.json(); if (!response.ok) throw new Error(json.error?.message ?? 'Unable to update limits.'); setMessage(`Limits updated for ${json.data.business.businessName}.`); await mutate(); }
    catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Unable to update limits.'); }
    finally { setBusy(''); }
  }
  return <div className="flex flex-col gap-4">{error && <p role="alert" className="text-sm text-destructive">{error.message}</p>}<p role="status" className="text-sm text-muted-foreground">{message}</p>{data?.accounts.map((account) => <Card key={account.id}><CardHeader><CardTitle>{account.businessName}</CardTitle><CardDescription>{account.ownerName} · {account.contactEmail} · {account.status}</CardDescription></CardHeader><CardContent><p className="mb-4 text-xs text-muted-foreground">Current caps: daily {formatNairaFromKobo(account.dailyLimitKobo)} · transaction {formatNairaFromKobo(account.transactionLimitKobo)} · approval {formatNairaFromKobo(account.approvalLimitKobo)}</p><form action={(form) => updateLimits(account.id, form)} className="grid gap-3 sm:grid-cols-3"><label className="grid gap-1 text-xs">Daily limit (kobo)<Input name="dailyLimitKobo" type="number" min="0" defaultValue={account.dailyLimitKobo} required /></label><label className="grid gap-1 text-xs">Transaction cap (kobo)<Input name="transactionLimitKobo" type="number" min="0" defaultValue={account.transactionLimitKobo} required /></label><label className="grid gap-1 text-xs">Approval threshold (kobo)<Input name="approvalLimitKobo" type="number" min="0" defaultValue={account.approvalLimitKobo} required /></label><Button disabled={busy === account.id}>Save spending controls</Button></form></CardContent></Card>)}{data?.accounts.length === 0 && <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">No business accounts have been created.</p>}</div>;
}
