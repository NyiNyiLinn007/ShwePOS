import { NextRequest, NextResponse } from 'next/server';
import { createProductSchema } from '@/lib/validations';
import { requirePermission, handleApiError, validateCsrf } from '@/lib/apiAuth';
import { createProduct, listProducts } from '@/services/productService';

export async function GET(request: NextRequest) {
  try {
    const user = await requirePermission('products', 'view');
    const searchParams = request.nextUrl.searchParams;
    const products = await listProducts(user, {
      search: searchParams.get('search') || '',
      categoryId: searchParams.get('categoryId') || '',
      includeInactive: searchParams.get('includeInactive') === 'true',
    });
    return NextResponse.json(products);
  } catch (error) {
    return handleApiError(error, 'Failed to fetch products');
  }
}

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('products', 'edit');

    const parsed = createProductSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const product = await createProduct(parsed.data, user);
    return NextResponse.json(product, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'Failed to create product');
  }
}
