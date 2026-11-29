import { createHash } from 'node:crypto';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { getDb } from '@/services/database/client';
import { resellerPurchaseLinks, resellerProfiles, resellerStorefronts } from '@/services/database/schema';
import { getPublicOrCustomerCatalogue } from '@/services/catalogue/catalogue-service';
import { formatNairaFromKobo } from '@/lib/utils/currency';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { buttonClassName } from '@/components/ui/button';

export const dynamic = 'force-dynamic';
export default async function SharedProductPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) notFound();
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const [link] = await getDb().select({ bundleId: resellerPurchaseLinks.bundleId, storeName: resellerStorefronts.storeName, slug: resellerStorefronts.slug }).from(resellerPurchaseLinks).innerJoin(resellerStorefronts, and(eq(resellerStorefronts.resellerUserId, resellerPurchaseLinks.resellerUserId), eq(resellerStorefronts.isPublished, true))).innerJoin(resellerProfiles, eq(resellerProfiles.userId, resellerPurchaseLinks.resellerUserId)).where(and(eq(resellerPurchaseLinks.tokenHash, tokenHash), isNull(resellerPurchaseLinks.revokedAt), gt(resellerPurchaseLinks.expiresAt, new Date()), eq(resellerProfiles.approvalStatus, 'APPROVED'))).limit(1);
  if (!link) notFound();
  const catalogue = await getPublicOrCustomerCatalogue({ page: 1, pageSize: 100, network: 'ALL', category: 'ALL', featured: 'ALL', q: '' });
  const bundle = catalogue.bundles.find((item) => item.id === link.bundleId);
  if (!bundle) notFound();
  return <main className="mx-auto max-w-2xl px-4 py-12"><Card><CardHeader><CardDescription>Shared by {link.storeName}</CardDescription><CardTitle>{bundle.name}</CardTitle><CardDescription>{bundle.networkCode} · {bundle.validityLabel}</CardDescription></CardHeader><CardContent className="flex flex-col gap-4"><p className="text-2xl font-bold">{formatNairaFromKobo(bundle.quote.finalPriceKobo)}</p><p className="flex items-center gap-2 text-sm text-muted-foreground"><ShieldCheck aria-hidden="true" />This link does not authorize payment. Sign in to review the current price and explicitly confirm your purchase through DATARA.</p><Link className={buttonClassName({ variant: 'primary' })} href="/login">Sign in to continue <ArrowRight data-icon="inline-end" /></Link><Link className="text-sm text-primary underline" href={`/store/${link.slug}`}>Visit {link.storeName}</Link></CardContent></Card></main>;
}
