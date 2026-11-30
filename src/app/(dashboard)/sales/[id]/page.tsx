import { notFound } from 'next/navigation';
import prisma from '@/lib/prisma';
import { requirePagePermission } from '@/lib/pageAuth';
import {
  canProcessSaleRefund,
  canViewAllStoreSales,
  hasCapability,
} from '@/lib/permissions';
import { SaleDetailClient } from '@/components/sales/SaleDetailClient';
import SaleDetailHeader from '@/components/sales/SaleDetailHeader';
import { serializePrismaData } from '@/lib/number';

interface SaleDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function SaleDetailPage({ params }: SaleDetailPageProps) {
  const session = await requirePagePermission('sales', 'view');
  const { id } = await params;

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

  const sale = await prisma.sale.findFirst({
    where: { id, storeId: session.user.storeId },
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
            select: {
              id: true,
              name: true,
              nameMm: true,
              sku: true,
              barcode: true,
              unit: true,
            },
          },
        },
      },
      payments: true,
      customer: {
        select: { id: true, name: true, phone: true, email: true },
      },
      user: {
        select: { id: true, name: true },
      },
    },
  });

  if (!sale) {
    notFound();
  }

  if (!canSeeAll && sale.userId !== session.user.id) {
    notFound();
  }

  return (
    <>
      <SaleDetailHeader invoiceNumber={sale.invoiceNumber} />

      <SaleDetailClient
        sale={serializePrismaData(sale)}
        userRole={session.user.role}
        canManageRefund={canProcessRefund}
      />
    </>
  );
}
