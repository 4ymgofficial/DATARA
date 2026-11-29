'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { Copy, ExternalLink, Store } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';

const fetcher = async (url: string) => { const response = await fetch(url, { cache: 'no-store' }); const json = await response.json(); if (!response.ok) throw new Error(json.error?.message ?? 'Unable to load storefront.'); return json.data; };
type StoreData = { id: string; slug: string; storeName: string; description: string; contactEmail: string | null; contactPhone: string | null; theme: string; isPublished: boolean };
type ShareLink = { id: string; bundleId: string; expiresAt: string | null; revokedAt: string | null; createdAt: string };
type Product = { id: string; name: string };
export function ResellerStorefrontClient({ products }: { products: Product[] }) {
  const { data, error, isLoading, mutate } = useSWR<{ store: StoreData | null }>('/api/reseller/storefront', fetcher);
  const { data: linkData, mutate: mutateLinks } = useSWR<{ links: ShareLink[] }>('/api/reseller/storefront/links', fetcher);
  const [message, setMessage] = useState(''); const [saving, setSaving] = useState(false); const [selectedBundle, setSelectedBundle] = useState(products[0]?.id ?? ''); const [newLink, setNewLink] = useState('');
  async function save(form: FormData) {
    setSaving(true); setMessage('');
    const payload = { slug: String(form.get('slug') ?? ''), storeName: String(form.get('storeName') ?? ''), description: String(form.get('description') ?? ''), contactEmail: String(form.get('contactEmail') ?? ''), contactPhone: String(form.get('contactPhone') ?? ''), theme: String(form.get('theme') ?? 'DATARA'), isPublished: form.get('isPublished') === 'on' };
    try { const response = await fetch('/api/reseller/storefront', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) }); const json = await response.json(); if (!response.ok) throw new Error(json.error?.message ?? 'Unable to save.'); setMessage('Storefront saved.'); await mutate(); }
    catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Unable to save storefront.'); }
    finally { setSaving(false); }
  }
  const store = data?.store;
  const storeUrl = store ? `${typeof window === 'undefined' ? '' : window.location.origin}/store/${store.slug}` : '';
  async function createShareLink() {
    setSaving(true); setMessage('');
    try { const response = await fetch('/api/reseller/storefront/links', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ bundleId: selectedBundle }) }); const json = await response.json(); if (!response.ok) throw new Error(json.error?.message ?? 'Unable to create link.'); const absoluteUrl = `${window.location.origin}${json.data.url}`; setNewLink(absoluteUrl); await mutateLinks(); }
    catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Unable to create link.'); }
    finally { setSaving(false); }
  }
  async function revokeShareLink(id: string) {
    setSaving(true);
    try { const response = await fetch('/api/reseller/storefront/links', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) }); const json = await response.json(); if (!response.ok) throw new Error(json.error?.message ?? 'Unable to revoke link.'); await mutateLinks(); setMessage('Share link revoked.'); }
    catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Unable to revoke link.'); }
    finally { setSaving(false); }
  }
  return <div className="flex flex-col gap-6">
    <Card><CardHeader><CardTitle className="flex items-center gap-2"><Store aria-hidden="true" />Your DATARA storefront</CardTitle><CardDescription>Set your store identity within approved DATARA themes. Public HTML and scripts are never accepted.</CardDescription></CardHeader><CardContent>
      {isLoading && <p className="text-sm text-muted-foreground">Loading storefront settings…</p>}{error && <p role="alert" className="text-sm text-destructive">{error.message}</p>}
      <form action={save} className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-medium">Store name<Input name="storeName" defaultValue={store?.storeName ?? ''} required minLength={2} maxLength={120} /></label>
        <label className="grid gap-1 text-sm font-medium">Public URL slug<Input name="slug" defaultValue={store?.slug ?? ''} required pattern="[a-z0-9][a-z0-9-]{1,44}[a-z0-9]" maxLength={48} /></label>
        <label className="grid gap-1 text-sm font-medium sm:col-span-2">Short description<Textarea name="description" defaultValue={store?.description ?? ''} maxLength={280} rows={3} /></label>
        <label className="grid gap-1 text-sm font-medium">Contact email<Input name="contactEmail" type="email" defaultValue={store?.contactEmail ?? ''} maxLength={255} /></label>
        <label className="grid gap-1 text-sm font-medium">Contact phone<Input name="contactPhone" type="tel" defaultValue={store?.contactPhone ?? ''} maxLength={20} /></label>
        <label className="grid gap-1 text-sm font-medium">DATARA theme<select name="theme" defaultValue={store?.theme ?? 'DATARA'} className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="DATARA">DATARA blue</option><option value="OCEAN">Ocean</option><option value="FOREST">Forest</option></select></label>
        <label className="flex items-center gap-2 self-end text-sm"><input type="checkbox" name="isPublished" defaultChecked={store?.isPublished ?? false} />Publish storefront</label>
        <div className="flex items-center gap-3 sm:col-span-2"><Button disabled={saving}>{saving ? 'Saving…' : 'Save storefront'}</Button><span role="status" className="text-sm text-muted-foreground">{message}</span></div>
      </form>
    </CardContent></Card>
    {store?.isPublished && <Card><CardHeader><CardTitle>Public storefront</CardTitle><CardDescription>Only products available in DATARA&apos;s public catalogue are shown.</CardDescription></CardHeader><CardContent className="flex flex-wrap items-center gap-3"><code className="rounded bg-muted px-3 py-2 text-sm">{storeUrl}</code><Button type="button" variant="outline" onClick={() => void navigator.clipboard.writeText(storeUrl)}><Copy data-icon="inline-start" />Copy link</Button><a className="text-sm text-primary underline" href={`/store/${store.slug}`} target="_blank" rel="noreferrer">Preview store <ExternalLink className="inline size-4" /></a></CardContent></Card>}
    <Card><CardHeader><CardTitle>Shareable product links</CardTitle><CardDescription>Links expire after 30 days and can be revoked. They never authorize wallet deductions; each customer reviews and confirms their own DATARA checkout.</CardDescription></CardHeader><CardContent className="flex flex-col gap-4"><div className="flex flex-col gap-2 sm:flex-row"><select value={selectedBundle} onChange={(event) => setSelectedBundle(event.target.value)} className="h-10 flex-1 rounded-md border border-input bg-background px-3 text-sm">{products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select><Button type="button" disabled={saving || !selectedBundle} onClick={() => void createShareLink()}>{saving ? 'Creating…' : 'Create link'}</Button></div>{newLink && <div className="flex flex-wrap items-center gap-2 rounded-lg border p-3"><code className="break-all text-sm">{newLink}</code><Button type="button" variant="outline" size="sm" onClick={() => void navigator.clipboard.writeText(newLink)}><Copy data-icon="inline-start" />Copy</Button></div>}<p role="status" className="text-sm text-muted-foreground">{message}</p>{linkData?.links.map((link) => <div key={link.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"><span>Product {products.find((product) => product.id === link.bundleId)?.name ?? link.bundleId.slice(0, 8)} · expires {link.expiresAt ? new Date(link.expiresAt).toLocaleDateString() : 'on revocation'}</span>{link.revokedAt ? <span className="text-muted-foreground">Revoked</span> : <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => void revokeShareLink(link.id)}>Revoke</Button>}</div>)}</CardContent></Card>
  </div>;
}
