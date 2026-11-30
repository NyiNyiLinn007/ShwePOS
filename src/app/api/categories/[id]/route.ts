import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { updateCategorySchema } from '@/lib/validations';
import { requirePermission, handleApiError, validateCsrf } from '@/lib/apiAuth';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, { params }: RouteParams) {
  try {
    const user = await requirePermission('categories', 'view');

    const { id } = await params;
    const category = await prisma.category.findFirst({
      where: { id, storeId: user.storeId },
      include: {
        _count: {
          select: { products: true },
        },
      },
    });

    if (!category) {
      return NextResponse.json(
        { error: 'Category not found' },
        { status: 404 }
      );
    }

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
    const body = await request.json();
    const parsed = updateCategorySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const target = await prisma.category.findFirst({
      where: { id, storeId: user.storeId },
      select: { id: true, isActive: true },
    });
    if (!target) {
      return NextResponse.json({ error: 'Category not found' }, { status: 404 });
    }

    if (
      parsed.data.isActive === false &&
      target.isActive === true &&
      !user.store.isOwner &&
      !user.store.permissions.modules.categories.delete
    ) {
      return NextResponse.json(
        { error: 'Insufficient permissions to deactivate categories' },
        { status: 403 }
      );
    }

    if (parsed.data.slug) {
      const existing = await prisma.category.findFirst({
        where: {
          storeId: user.storeId,
          slug: parsed.data.slug,
          id: { not: id },
        },
      });

      if (existing) {
        return NextResponse.json(
          { error: 'A category with this slug already exists' },
          { status: 409 }
        );
      }
    }

    const category = await prisma.category.update({
      where: { id: target.id },
      data: parsed.data,
      include: {
        _count: {
          select: { products: true },
        },
      },
    });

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

    const target = await prisma.category.findFirst({
      where: { id, storeId: user.storeId },
      select: { id: true },
    });
    if (!target) {
      return NextResponse.json({ error: 'Category not found' }, { status: 404 });
    }

    const productCount = await prisma.product.count({
      where: { storeId: user.storeId, categoryId: id },
    });

    if (productCount > 0) {
      return NextResponse.json(
        { error: `Cannot delete category: ${productCount} product(s) are using this category. Reassign them first.` },
        { status: 409 }
      );
    }

    await prisma.category.delete({
      where: { id: target.id },
    });

    return NextResponse.json({ message: 'Category deleted successfully' });
  } catch (error) {
    return handleApiError(error, 'Failed to delete category');
  }
}
