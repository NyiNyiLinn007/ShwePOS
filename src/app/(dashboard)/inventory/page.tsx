import prisma from '@/lib/prisma';
import { InventoryClient } from '@/components/inventory/InventoryClient';
import { requirePagePermission } from '@/lib/pageAuth';
import { hasModulePermission } from '@/lib/permissions';
import { serializePrismaData } from '@/lib/number';

export default async function InventoryPage() {
  const session = await requirePagePermission('inventory', 'view');
  const storeId = session.user.storeId;
  const canEdit = hasModulePermission(
    session.user.store.permissions,
    'inventory',
    'edit',
    session.user.store.isOwner
  );

  const [products, recentMovements] = await Promise.all([
    prisma.product.findMany({
      where: { storeId, isActive: true },
      select: {
        id: true,
        name: true,
        nameMm: true,
        sku: true,
        stockQuantity: true,
        lowStockThreshold: true,
        unit: true,
        imageUrl: true,
        batchNumber: true,
        expiryDate: true,
        isActive: true,
        category: {
          select: { id: true, name: true, nameMm: true },
        },
      },
      orderBy: { name: 'asc' },
    }),
    prisma.stockMovement.findMany({
      where: { storeId },
      include: {
        product: {
          select: { id: true, name: true, nameMm: true, sku: true, unit: true },
        },
        user: {
          select: { id: true, name: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    }),
  ]);

  return (
    <InventoryClient
      initialProducts={serializePrismaData(products)}
      initialMovements={serializePrismaData(recentMovements)}
      canEdit={canEdit}
    />
  );
}
