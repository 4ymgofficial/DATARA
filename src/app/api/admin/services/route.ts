import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { requireAdmin } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { getDb } from '@/services/database/client';
import { serviceProducts, serviceProviders } from '@/services/database/schema';
import { ensureCoreServicesCatalogue } from '@/services/catalogue/services-catalogue';
import { SERVICE_FULFILMENT_AVAILABLE } from '@/services/fulfilment/service-capabilities';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireAdmin();
    await ensureCoreServicesCatalogue();
    const db = getDb();

    const [providers, products] = await Promise.all([
      db.select().from(serviceProviders).orderBy(serviceProviders.sortOrder),
      db
        .select({
          id: serviceProducts.id,
          providerId: serviceProducts.providerId,
          providerCode: serviceProviders.code,
          category: serviceProducts.category,
          sku: serviceProducts.sku,
          name: serviceProducts.name,
          productType: serviceProducts.productType,
          fixedPriceKobo: serviceProducts.fixedPriceKobo,
          minAmountKobo: serviceProducts.minAmountKobo,
          maxAmountKobo: serviceProducts.maxAmountKobo,
          customerDiscountPercentBps: serviceProducts.customerDiscountPercentBps,
          resellerDiscountPercentBps: serviceProducts.resellerDiscountPercentBps,
          feeKobo: serviceProducts.feeKobo,
          isActive: serviceProducts.isActive,
          isFeatured: serviceProducts.isFeatured,
          displayOrder: serviceProducts.displayOrder,
        })
        .from(serviceProducts)
        .innerJoin(serviceProviders, eq(serviceProviders.id, serviceProducts.providerId))
        .orderBy(serviceProducts.displayOrder),
    ]);

    return NextResponse.json({
      ok: true,
      data: {
        providers,
        products,
        fulfilmentAvailable: SERVICE_FULFILMENT_AVAILABLE,
      },
    });
  } catch (err) {
    const status = err instanceof ApplicationError ? err.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(err), { status });
  }
}

const updateProviderSchema = z.object({
  type: z.literal('PROVIDER'),
  providerId: z.string().uuid(),
  isActive: z.boolean().optional(),
  isInMaintenance: z.boolean().optional(),
  maintenanceMessage: z.string().optional().nullable(),
});

const updateProductSchema = z.object({
  type: z.literal('PRODUCT'),
  productId: z.string().uuid(),
  isActive: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    await requireAdmin();
    const body = await req.json().catch(() => null);

    if (body?.type === 'PROVIDER') {
      const parsed = updateProviderSchema.safeParse(body);
      if (!parsed.success) throw new ApplicationError('VALIDATION_ERROR', 'Invalid provider update body', 400);

      if (parsed.data.isActive === true && !SERVICE_FULFILMENT_AVAILABLE) {
        throw new ApplicationError('CONFLICT', 'A verified service provider is required before enabling this provider.', 409);
      }

      const db = getDb();
      await db
        .update(serviceProviders)
        .set({
          isActive: parsed.data.isActive,
          isInMaintenance: parsed.data.isInMaintenance,
          maintenanceMessage: parsed.data.maintenanceMessage,
          updatedAt: new Date(),
        })
        .where(eq(serviceProviders.id, parsed.data.providerId));

      return NextResponse.json({ ok: true });
    } else if (body?.type === 'PRODUCT') {
      const parsed = updateProductSchema.safeParse(body);
      if (!parsed.success) throw new ApplicationError('VALIDATION_ERROR', 'Invalid product update body', 400);

      if (parsed.data.isActive === true && !SERVICE_FULFILMENT_AVAILABLE) {
        throw new ApplicationError('CONFLICT', 'A verified service provider is required before enabling this product.', 409);
      }

      const db = getDb();
      await db
        .update(serviceProducts)
        .set({
          isActive: parsed.data.isActive,
          isFeatured: parsed.data.isFeatured,
          updatedAt: new Date(),
        })
        .where(eq(serviceProducts.id, parsed.data.productId));

      return NextResponse.json({ ok: true });
    }

    throw new ApplicationError('VALIDATION_ERROR', 'Missing update type', 400);
  } catch (err) {
    const status = err instanceof ApplicationError ? err.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(err), { status });
  }
}
