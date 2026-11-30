import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { updateCategorySchema } from '@/lib/validations';
import { requirePermission, handleApiError, validateCsrf } from '@/lib/apiAuth';
import { logAudit } from '@/services/auditService';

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
      select: { id: true, name: true },
    });
    if (!target) {
      return NextResponse.json({ error: 'Category not found' }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      const productCount = await tx.product.count({
        where: { storeId: user.storeId, categoryId: target.id },
      });

      if (productCount > 0) {
        throw Object.assign(
          new Error(
            `Cannot delete category: ${productCount} product(s) are using this category. Reassign them first.`
          ),
          { isCategoryInUse: true, productCount }
        );
      }

      // CRITICAL (C-1): Deactivate any active category-scoped promotions BEFORE deleting the category
      // so PostgreSQL ON DELETE SET NULL never turns a category promotion into a store-wide discount!
      const deactivatedPromos = await tx.promotion.updateMany({
        where: {
          storeId: user.storeId,
          categoryId: target.id,
          isActive: true,
        },
        data: { isActive: false },
      });

      await tx.category.delete({
        where: { id: target.id },
      });

      if (deactivatedPromos.count > 0) {
        await logAudit(
          {
            storeId: user.storeId,
            userId: user.id,
            action: 'PROMOTION_UPDATED',
            entityType: 'PROMOTION',
            entityId: target.id,
            summary: `Deactivated ${deactivatedPromos.count} promotion(s) linked to deleted category "${target.name}"`,
            metadata: {
              deletedCategoryId: target.id,
              deletedCategoryName: target.name,
              deactivatedPromotions: deactivatedPromos.count,
            },
          },
          tx
        );
      }
    });

    return NextResponse.json({ message: 'Category deleted successfully' });
  } catch (error) {
    if (error instanceof Error && 'isCategoryInUse' in error) {
      return NextResponse.json(
        { error: error.message },
        { status: 409 }
      );
    }
    return handleApiError(error, 'Failed to delete category');
  }
}
