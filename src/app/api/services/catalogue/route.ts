import { NextRequest, NextResponse } from 'next/server';
import { listServiceProducts, listServiceProviders } from '@/services/catalogue/services-catalogue';
import { ServiceCategory } from '@/types/domain';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { SERVICE_FULFILMENT_AVAILABLE } from '@/services/fulfilment/service-capabilities';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const categoryParam = searchParams.get('category')?.trim().toUpperCase();
    const providerCode = searchParams.get('providerCode')?.trim().toUpperCase() || undefined;
    const search = searchParams.get('search')?.trim() || undefined;

    let category: ServiceCategory | undefined = undefined;
    if (categoryParam && Object.values(ServiceCategory).includes(categoryParam as ServiceCategory)) {
      category = categoryParam as ServiceCategory;
    }

    const [providers, products] = await Promise.all([
      listServiceProviders(category),
      SERVICE_FULFILMENT_AVAILABLE
        ? listServiceProducts({ category, providerCode, search })
        : Promise.resolve([]),
    ]);

    return NextResponse.json({
      ok: true,
      data: {
        providers: SERVICE_FULFILMENT_AVAILABLE
          ? providers
          : providers.map((provider) => ({ ...provider, isActive: false })),
        products,
        fulfilmentAvailable: SERVICE_FULFILMENT_AVAILABLE,
        unavailableReason: SERVICE_FULFILMENT_AVAILABLE
          ? null
          : 'A verified service provider is not configured.',
      },
    });
  } catch (err) {
    const status = err instanceof ApplicationError ? err.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(err), { status });
  }
}
