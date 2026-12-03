import { NextRequest, NextResponse } from 'next/server';
import { updateProductSchema } from '@/lib/validations';
import { requirePermission, handleApiError, validateCsrf } from '@/lib/apiAuth';
import {
  deactivateProduct,
  getProductById,
  updateProduct,
} from '@/services/productService';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, { params }: RouteParams) {
  try {
    const user = await requirePermission('products', 'view');
    const { id } = await params;
    const product = await getProductById(id, user);
    return NextResponse.json(product);
  } catch (error) {
    return handleApiError(error, 'Failed to fetch product');
  }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('products', 'edit');
    const { id } = await params;

    const parsed = updateProductSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const product = await updateProduct(id, parsed.data, user);
    return NextResponse.json(product);
  } catch (error) {
    return handleApiError(error, 'Failed to update product');
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('products', 'delete');
    const { id } = await params;
    const result = await deactivateProduct(id, user);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'Failed to delete product');
  }
}
