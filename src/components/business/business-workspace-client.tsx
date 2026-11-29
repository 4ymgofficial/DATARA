'use client';

import { useMemo, useState } from 'react';
import useSWR from 'swr';
import { Building2, FileUp, Plus, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatNairaFromKobo } from '@/lib/utils/currency';

type Beneficiary = { id: string; displayName: string; phone: string; isActive: boolean };
type Business = { id: string; businessName: string; contactEmail: string; contactPhone: string; status: string; dailyLimitKobo: number; transactionLimitKobo: number; approvalLimitKobo: number };
type BusinessData = { business: Business | null; role: string | null; beneficiaries: Beneficiary[] };
type Bundle = { id: string; name: string; networkCode: string; finalPriceKobo: number };
const fetcher = async (url: string) => { const response = await fetch(url, { cache: 'no-store' }); const json = await response.json(); if (!response.ok) throw new Error(json.error?.message ?? 'Unable to load business account.'); return json.data; };
export function BusinessWorkspaceClient({ bundles }: { bundles: Bundle[] }) {
  const { data, error, isLoading, mutate } = useSWR<BusinessData>('/api/business', fetcher);
  const [notice, setNotice] = useState(''); const [selectedBundle, setSelectedBundle] = useState(bundles[0]?.id ?? ''); const [phones, setPhones] = useState(''); const [preview, setPreview] = useState<{ recipientCount: number; estimatedUnitPriceKobo: number; estimatedTotalKobo: number; recipients: string[]; note: string } | null>(null); const [busy, setBusy] = useState(false);
  const normalizedPhones = useMemo(() => phones.split(/[\n,;]+/).map((phone) => phone.trim()).filter(Boolean), [phones]);
  async function createBusiness(form: FormData) {
    setBusy(true); setNotice('');
    try { const response = await fetch('/api/business', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ businessName: form.get('businessName'), contactEmail: form.get('contactEmail'), contactPhone: form.get('contactPhone') }) }); const json = await response.json(); if (!response.ok) throw new Error(json.error?.message ?? 'Unable to create account.'); setNotice('Business account created.'); await mutate(); }
    catch (cause) { setNotice(cause instanceof Error ? cause.message : 'Unable to create account.'); }
    finally { setBusy(false); }
  }
  async function addBeneficiary(form: FormData) {
    setBusy(true); setNotice('');
    try { const response = await fetch('/api/business', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ displayName: form.get('displayName'), phone: form.get('phone') }) }); const json = await response.json(); if (!response.ok) throw new Error(json.error?.message ?? 'Unable to add beneficiary.'); setNotice('Beneficiary added.'); await mutate(); }
    catch (cause) { setNotice(cause instanceof Error ? cause.message : 'Unable to add beneficiary.'); }
    finally { setBusy(false); }
  }
  async function importCsv(file?: File) {
    if (!file) return;
    const rows = (await file.text()).split(/\r?\n/).map((row) => row.trim()).filter(Boolean);
    const candidates = rows.slice(/^name[,;\t].*phone/i.test(rows[0] ?? '') ? 1 : 0).map((row) => row.split(/[,;\t]/).map((item) => item.trim())).filter((row) => row.length >= 2 && row[0] && row[1]);
    const duplicates = candidates.filter((row, index) => candidates.findIndex((other) => other[1] === row[1]) !== index);
    if (duplicates.length || candidates.length === 0 || candidates.length > 250) { setNotice(duplicates.length ? 'CSV contains duplicate phone numbers. Remove duplicates and import again.' : 'CSV must contain 1–250 rows with name and phone columns.'); return; }
    setBusy(true); let added = 0; let rejected = 0;
    for (const row of candidates) {
      try { const response = await fetch('/api/business', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ displayName: row[0], phone: row[1] }) }); if (response.ok) added += 1; else rejected += 1; }
      catch { rejected += 1; }
    }
    setNotice(`CSV import complete: ${added} added, ${rejected} rejected.`); await mutate(); setBusy(false);
  }
  async function loadPreview() {
    setBusy(true); setNotice('');
    try { const response = await fetch('/api/business/bulk', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode: 'preview', bundleId: selectedBundle, phones: normalizedPhones }) }); const json = await response.json(); if (!response.ok) throw new Error(json.error?.message ?? 'Unable to preview batch.'); setPreview(json.data); }
    catch (cause) { setNotice(cause instanceof Error ? cause.message : 'Unable to preview batch.'); }
    finally { setBusy(false); }
  }
  async function confirmBatch() {
    if (!preview) return;
    setBusy(true); setNotice('Each order is being submitted separately. Do not retry if a result is unknown.');
    try { const response = await fetch('/api/business/bulk', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode: 'confirm', bundleId: selectedBundle, phones: preview.recipients, idempotencyKey: crypto.randomUUID() }) }); const json = await response.json(); if (!response.ok) throw new Error(json.error?.message ?? 'Unable to authorize batch.'); const result = json.data; setNotice(`Batch ${result.status}: ${result.succeededCount} successful, ${result.failedCount} failed, ${result.unknownCount} awaiting reconciliation. Actual debit: ${formatNairaFromKobo(result.totalCostKobo)}.`); setPreview(null); }
    catch (cause) { setNotice(cause instanceof Error ? cause.message : 'Unable to authorize batch.'); }
    finally { setBusy(false); }
  }
  if (isLoading) return <p className="text-sm text-muted-foreground">Loading business workspace…</p>;
  if (error) return <p role="alert" className="text-sm text-destructive">{error.message}</p>;
  if (!data?.business) return <Card><CardHeader><CardTitle>Set up a business account</CardTitle><CardDescription>Create an organization workspace that reuses DATARA identity and wallet checkout.</CardDescription></CardHeader><CardContent><form action={createBusiness} className="grid gap-4 sm:grid-cols-2"><label className="grid gap-1 text-sm">Business name<Input name="businessName" required minLength={2} maxLength={160} /></label><label className="grid gap-1 text-sm">Contact email<Input name="contactEmail" type="email" required /></label><label className="grid gap-1 text-sm">Contact phone<Input name="contactPhone" type="tel" required minLength={10} /></label><Button disabled={busy} className="self-end">{busy ? 'Creating…' : 'Create business account'}</Button></form><p role="status" className="mt-3 text-sm text-muted-foreground">{notice}</p></CardContent></Card>;
  const business = data.business;
  return <div className="flex flex-col gap-6">
    <Card><CardHeader><CardTitle className="flex items-center gap-2"><Building2 aria-hidden="true" />{business.businessName}</CardTitle><CardDescription>Business access is isolated by organization membership. Current access: {data.role}. Bulk purchases charge the authorizing member&apos;s DATARA wallet; they use the shared purchase and ledger engine.</CardDescription></CardHeader><CardContent className="grid gap-3 sm:grid-cols-3"><div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Account status</p><p className="font-semibold">{business.status}</p></div><div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Daily purchase limit</p><p className="font-semibold">{formatNairaFromKobo(business.dailyLimitKobo)}</p></div><div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Per-transaction limit</p><p className="font-semibold">{formatNairaFromKobo(business.transactionLimitKobo)}</p></div></CardContent></Card>
    <Card><CardHeader><CardTitle>Beneficiaries</CardTitle><CardDescription>Only approved, active recipients can be included in a bulk order.</CardDescription></CardHeader><CardContent className="flex flex-col gap-4"><form action={addBeneficiary} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]"><label className="grid gap-1 text-sm">Name<Input name="displayName" required maxLength={120} /></label><label className="grid gap-1 text-sm">Nigerian phone<Input name="phone" required minLength={10} maxLength={20} /></label><Button disabled={busy} className="self-end"><Plus data-icon="inline-start" />Add beneficiary</Button></form><label className="grid gap-2 text-sm"><span className="flex items-center gap-2"><FileUp aria-hidden="true" />Import CSV (name, phone)</span><Input type="file" accept=".csv,text/csv" onChange={(event) => void importCsv(event.target.files?.[0])} disabled={busy} /></label><div className="grid gap-2 sm:grid-cols-2">{data.beneficiaries.map((person) => <div key={person.id} className="flex items-center justify-between rounded-lg border p-3 text-sm"><span>{person.displayName}</span><span className="font-mono text-muted-foreground">{person.phone}</span></div>)}</div><p role="status" className="text-sm text-muted-foreground">{notice}</p></CardContent></Card>
    <Card><CardHeader><CardTitle>Bulk data purchase</CardTitle><CardDescription>Preview validates duplicate numbers, product price, beneficiary status and configured spending controls before you authorize the batch.</CardDescription></CardHeader><CardContent className="flex flex-col gap-4"><label className="grid gap-1 text-sm">Product<select value={selectedBundle} onChange={(event) => setSelectedBundle(event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm">{bundles.map((bundle) => <option value={bundle.id} key={bundle.id}>{bundle.networkCode} · {bundle.name} · {formatNairaFromKobo(bundle.finalPriceKobo)}</option>)}</select></label><label className="grid gap-1 text-sm">Recipient phone numbers (one per line or comma-separated)<textarea value={phones} onChange={(event) => setPhones(event.target.value)} rows={5} maxLength={6000} className="rounded-md border border-input bg-background px-3 py-2 font-mono text-sm" placeholder={data.beneficiaries.slice(0, 3).map((person) => person.phone).join('\n')} /></label><div className="flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck aria-hidden="true" />One-by-one fulfilment, per-order tracking, no automatic retry for unknown results.</div><Button disabled={busy || !selectedBundle} onClick={() => void loadPreview()}>{busy ? 'Checking…' : 'Preview batch'}</Button>{preview && <div className="rounded-lg border bg-muted/30 p-4"><p className="font-semibold">Confirm {preview.recipientCount} recipients</p><p className="mt-1 text-sm">Estimated unit rate {formatNairaFromKobo(preview.estimatedUnitPriceKobo)} · estimated total {formatNairaFromKobo(preview.estimatedTotalKobo)}</p><p className="mt-1 text-xs text-muted-foreground">{preview.note}</p><Button className="mt-3" disabled={busy} onClick={() => void confirmBatch()}>{busy ? 'Submitting…' : 'Authorize and submit'}</Button></div>}</CardContent></Card>
  </div>;
}
