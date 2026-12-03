import { NextRequest, NextResponse } from 'next/server';
import { updateCategorySchema } from '@/lib/validations';
import { requirePermission, handleApiError, validateCsrf } from '@/lib/apiAuth';
import {
  deleteCategory,
  getCategoryById,
  updateCategory,
} from '@/services/inventoryService';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, { params }: RouteParams) {
  try {
    const user = await requirePermission('categories', 'view');
    const { id } = await params;
    const category = await getCategoryById(id, user);
    return NextResponse.json(category);
  } catch (error) {
    return handleApiError(error, 'Failed to fetch category');
  }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('categories', 'edit');
    const { id } = await params;

    const parsed = updateCategorySchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const category = await updateCategory(id, parsed.data, user);
    return NextResponse.json(category);
  } catch (error) {
    return handleApiError(error, 'Failed to update category');
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('categories', 'delete');
    const { id } = await params;
    const result = await deleteCategory(id, user);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'Failed to delete category');
  }
}
