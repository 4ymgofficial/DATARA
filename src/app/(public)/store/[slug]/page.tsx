import Link from 'next/link';
import { notFound } from 'next/navigation';
import { and, eq } from 'drizzle-orm';
import { ArrowRight, Store } from 'lucide-react';
import { getDb } from '@/services/database/client';
import { resellerProfiles, resellerStorefronts, users } from '@/services/database/schema';
import { getPublicOrCustomerCatalogue } from '@/services/catalogue/catalogue-service';
import { formatNairaFromKobo } from '@/lib/utils/currency';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { buttonClassName } from '@/components/ui/button';

export const dynamic = 'force-dynamic';
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [store] = await getDb().select({ storeName: resellerStorefronts.storeName, description: resellerStorefronts.description }).from(resellerStorefronts).where(and(eq(resellerStorefronts.slug, slug), eq(resellerStorefronts.isPublished, true))).limit(1);
  return { title: store?.storeName ?? 'DATARA Reseller Store', description: store?.description ?? 'DATARA authorized reseller storefront.' };
}
export default async function PublicResellerStorePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [store] = await getDb().select({ id: resellerStorefronts.id, resellerUserId: resellerStorefronts.resellerUserId, storeName: resellerStorefronts.storeName, description: resellerStorefronts.description, contactEmail: resellerStorefronts.contactEmail, contactPhone: resellerStorefronts.contactPhone, theme: resellerStorefronts.theme }).from(resellerStorefronts).innerJoin(resellerProfiles, eq(resellerProfiles.userId, resellerStorefronts.resellerUserId)).innerJoin(users, eq(users.id, resellerStorefronts.resellerUserId)).where(and(eq(resellerStorefronts.slug, slug), eq(resellerStorefronts.isPublished, true), eq(resellerProfiles.approvalStatus, 'APPROVED'), eq(users.status, 'ACTIVE'))).limit(1);
  if (!store) notFound();
  const catalogue = await getPublicOrCustomerCatalogue({ page: 1, pageSize: 24, network: 'ALL', category: 'ALL', featured: 'ALL', q: '' });
  const themeClass = store.theme === 'FOREST' ? 'from-emerald-700 to-teal-600' : store.theme === 'OCEAN' ? 'from-cyan-700 to-blue-600' : 'from-blue-700 to-indigo-600';
  return <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 lg:px-8"><header className={`rounded-3xl bg-gradient-to-br ${themeClass} p-7 text-white sm:p-10`}><div className="flex items-center gap-3"><div className="flex size-12 items-center justify-center rounded-2xl bg-white/15"><Store aria-hidden="true" /></div><div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/75">DATARA authorized reseller</p><h1 className="mt-1 text-2xl font-bold sm:text-3xl">{store.storeName}</h1></div></div>{store.description && <p className="mt-5 max-w-2xl text-sm leading-relaxed text-white/85">{store.description}</p>}<p className="mt-3 text-xs text-white/70">Product availability and retail prices are confirmed by DATARA at checkout.</p></header><section className="flex flex-col gap-4"><div><h2 className="text-xl font-semibold">Available services</h2><p className="mt-1 text-sm text-muted-foreground">Public catalogue prices only. Supplier costs and reseller wallet data are never exposed.</p></div>{catalogue.bundles.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{catalogue.bundles.map((bundle) => <Card key={bundle.id}><CardHeader><CardTitle className="text-base">{bundle.name}</CardTitle><CardDescription>{bundle.networkCode} · {bundle.validityLabel}</CardDescription></CardHeader><CardContent className="flex items-center justify-between gap-3"><span className="font-semibold">{formatNairaFromKobo(bundle.quote.finalPriceKobo)}</span><Link href="/register?source=storefront" className={buttonClassName({ variant: 'primary', size: 'sm' })}>Continue <ArrowRight data-icon="inline-end" /></Link></CardContent></Card>)}</div> : <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">No public products are available right now.</p>}</section><footer className="rounded-xl border p-4 text-sm text-muted-foreground">Questions about this store? {store.contactEmail ? <a className="text-primary underline" href={`mailto:${store.contactEmail}`}>{store.contactEmail}</a> : store.contactPhone ? <a className="text-primary underline" href={`tel:${store.contactPhone}`}>{store.contactPhone}</a> : 'Contact the reseller through their DATARA support channel.'}</footer></main>;
}
