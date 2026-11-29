import prisma from '@/lib/prisma';
import { SalesClient } from '@/components/sales/SalesClient';
import { requirePagePermission } from '@/lib/pageAuth';
import { serializePrismaData } from '@/lib/number';

export default async function SalesPage() {
  const session = await requirePagePermission('sales', 'view');
  const where =
    session.user.role === 'CASHIER'
      ? { storeId: session.user.storeId, userId: session.user.id }
      : { storeId: session.user.storeId };

  const sales = await prisma.sale.findMany({
    where,
    include: {
      items: {
        include: {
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

  return <SalesClient initialSales={serializePrismaData(sales)} />;
}
