import { desc, eq } from 'drizzle-orm';
import { requireReseller } from '@/lib/security/auth-guards';
import { getDb, isDatabaseConfigured } from '@/services/database/client';
import { getCustomerWalletSummary } from '@/services/wallet/ledger-service';
import { dataBundles, notifications, orders } from '@/services/database/schema';
import { getCustomerSafeOrderStatus } from '@/services/orders/order-lifecycle';
import { OrdersTrackerClient } from '@/components/orders/orders-tracker-client';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Transactions & Wholesale Orders — Reseller',
};

export default async function ResellerTransactionsPage() {
  const ctx = await requireReseller({ requireApproved: true });
  const dbReady = isDatabaseConfigured();
  const summary = dbReady ? await getCustomerWalletSummary(ctx.userId, { limit: 30 }) : null;

  const db = dbReady ? getDb() : null;
  const [resellerOrders, userNotifications] = db
    ? await Promise.all([
        db
          .select({
            id: orders.id,
            reference: orders.reference,
            recipientPhone: orders.recipientPhone,
            networkCode: orders.networkCode,
            unitPriceKobo: orders.unitPriceKobo,
            status: orders.status,
            supplierReference: orders.supplierReference,
            isTest: orders.isTest,
            createdAt: orders.createdAt,
            completedAt: orders.completedAt,
            bundleName: dataBundles.name,
          })
          .from(orders)
          .innerJoin(dataBundles, eq(dataBundles.id, orders.dataBundleId))
          .where(eq(orders.buyerUserId, ctx.userId))
          .orderBy(desc(orders.createdAt))
          .limit(50),
        db
          .select({
            id: notifications.id,
            title: notifications.title,
            body: notifications.body,
            isRead: notifications.isRead,
            createdAt: notifications.createdAt,
          })
          .from(notifications)
          .where(eq(notifications.userId, ctx.userId))
          .orderBy(desc(notifications.createdAt))
          .limit(20),
      ])
    : [[], []];

  return (
    <OrdersTrackerClient
      dbReady={dbReady}
      buyDataHref="/reseller/buy-data"
      portalLabel="Reseller Wholesale"
      initialOrders={resellerOrders.map((o) => {
        const safe = getCustomerSafeOrderStatus(o.status);
        return {
          id: o.id,
          reference: o.reference,
          recipientPhone: o.recipientPhone,
          networkCode: o.networkCode ?? 'MTN',
          unitPriceKobo: o.unitPriceKobo,
          status: o.status,
          safeStatusLabel: safe.label,
          safeStatusDescription: safe.description,
          safeStatusTone: safe.tone,
          supplierReference: o.supplierReference,
          isTest: o.isTest,
          bundleName: o.bundleName,
          createdAt: o.createdAt.toISOString(),
          completedAt: o.completedAt?.toISOString() ?? null,
        };
      })}
      initialPayments={(summary?.recentPayments ?? []).map((p) => ({
        id: p.id,
        reference: p.reference,
        channel: p.channel,
        gatewayProvider: p.gatewayProvider,
        paymentMode: p.paymentMode,
        amountKobo: p.amountKobo,
        status: p.status,
        createdAt: p.createdAt.toISOString(),
      }))}
      initialNotifications={userNotifications.map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body,
        isRead: n.isRead,
        createdAt: n.createdAt.toISOString(),
      }))}
    />
  );
}
