import type { Metadata } from 'next';
import prisma from '@/lib/prisma';

export const metadata: Metadata = {
  title: 'Sales History',
};
import { SalesClient } from '@/components/sales/SalesClient';
import { requirePagePermission } from '@/lib/pageAuth';
import {
  canProcessSaleRefund,
  canViewAllStoreSales,
  hasCapability,
} from '@/lib/permissions';
import { serializePrismaData } from '@/lib/number';

export default async function SalesPage() {
  const session = await requirePagePermission('sales', 'view');
  const canSeeAll = canViewAllStoreSales(
    session.user.store.permissions,
    session.user.store.isOwner,
    session.user.store.roleSystemKey
  );
  const canViewCost = hasCapability(
    session.user.store.permissions,
    'viewCostAndProfit',
    session.user.store.isOwner
  );
  const canProcessRefund = canProcessSaleRefund(
    session.user.store.permissions,
    session.user.store.isOwner
  );
  const canExportData = hasCapability(
    session.user.store.permissions,
    'exportData',
    session.user.store.isOwner
  );

  const where = canSeeAll
    ? { storeId: session.user.storeId }
    : { storeId: session.user.storeId, userId: session.user.id };

  const sales = await prisma.sale.findMany({
    where,
    include: {
      items: {
        select: {
          id: true,
          saleId: true,
          productId: true,
          quantity: true,
          refundedQuantity: true,
          unitName: true,
          unitFactor: true,
          unitPrice: true,
          ...(canViewCost ? { costPrice: true } : {}),
          discount: true,
          total: true,
          product: {
            select: { id: true, name: true, nameMm: true, sku: true, unit: true },
          },
        },
      },
      payments: true,
      customer: {
        select: { id: true, name: true, phone: true },
      },
      user: {
        select: { id: true, name: true },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 500,
  });

  return (
    <SalesClient
      initialSales={serializePrismaData(sales)}
      canProcessRefund={canProcessRefund}
      canExportData={canExportData}
    />
  );
}
