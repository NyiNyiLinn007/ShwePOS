import prisma from '@/lib/prisma';
import { ProductsClient } from '@/components/products/ProductsClient';
import { requirePagePermission } from '@/lib/pageAuth';
import { hasCapability, hasModulePermission } from '@/lib/permissions';
import { toNumber } from '@/lib/number';

export default async function ProductsPage() {
  const session = await requirePagePermission('products', 'view');
  const storeId = session.user.storeId;
  const canEdit = hasModulePermission(
    session.user.store.permissions,
    'products',
    'edit',
    session.user.store.isOwner
  );
  const canDelete = hasModulePermission(
    session.user.store.permissions,
    'products',
    'delete',
    session.user.store.isOwner
  );
  const canViewCost = hasCapability(
    session.user.store.permissions,
    'viewCostAndProfit',
    session.user.store.isOwner
  );
  const canUseMultiUnit = session.user.store.planFeatures.multiUnitPackaging;

  const [products, categories] = await Promise.all([
    prisma.product.findMany({
      where: { storeId },
      include: {
        category: {
          select: {
            id: true,
            name: true,
            nameMm: true,
          },
        },
        productUnits: {
          orderBy: { conversionFactor: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.category.findMany({
      where: { storeId },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    }),
  ]);

  const serializedProducts = products.map((product) => ({
    ...product,
    costPrice: canViewCost ? toNumber(product.costPrice) : 0,
    sellingPrice: toNumber(product.sellingPrice),
    stockQuantity: toNumber(product.stockQuantity),
    lowStockThreshold: toNumber(product.lowStockThreshold),
    expiryDate: product.expiryDate ? product.expiryDate.toISOString() : null,
    productUnits: product.productUnits.map((u) => ({
      id: u.id,
      productId: u.productId,
      unitName: u.unitName,
      nameMm: u.nameMm,
      conversionFactor: toNumber(u.conversionFactor),
      sellingPrice: toNumber(u.sellingPrice),
      barcode: u.barcode,
    })),
  }));

  return (
    <ProductsClient
      initialProducts={serializedProducts}
      categories={categories}
      userRole={session.user.role}
      canEdit={canEdit}
      canDelete={canDelete}
      canViewCost={canViewCost}
      canUseMultiUnit={canUseMultiUnit}
    />
  );
}
