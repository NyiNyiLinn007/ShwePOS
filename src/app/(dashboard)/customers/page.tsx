import prisma from '@/lib/prisma';
import { CustomersClient } from '@/components/customers/CustomersClient';
import { requirePagePermission } from '@/lib/pageAuth';
import {
  canManageCustomerCredit,
  canViewAllStoreSales,
  hasModulePermission,
} from '@/lib/permissions';
import { toNumber } from '@/lib/number';

export const dynamic = 'force-dynamic';

export default async function CustomersPage() {
  const session = await requirePagePermission('customers', 'view');
  const storeId = session.user.storeId;
  const canEdit = hasModulePermission(
    session.user.store.permissions,
    'customers',
    'edit',
    session.user.store.isOwner
  );
  const canDelete = hasModulePermission(
    session.user.store.permissions,
    'customers',
    'delete',
    session.user.store.isOwner
  );
  const canManageCredit = canManageCustomerCredit(
    session.user.store.permissions,
    session.user.store.isOwner,
    session.user.store.roleSystemKey
  );
  const canViewAllSales = canViewAllStoreSales(
    session.user.store.permissions,
    session.user.store.isOwner,
    session.user.store.roleSystemKey
  );
  const saleScope = canViewAllSales ? { storeId } : { storeId, userId: session.user.id };

  const saleSelect = {
    id: true,
    customerId: true,
    totalAmount: true,
    paidAmount: true,
    dueAmount: true,
    paymentMethod: true,
    createdAt: true,
    status: true,
    invoiceNumber: true,
  } as const;

  const [customers, purchaseCounts, unpaidSalesList] = await Promise.all([
    prisma.customer.findMany({
      where: { storeId },
      include: {
        sales: {
          where: saleScope,
          select: saleSelect,
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
        salePayments: {
          where: { storeId, type: 'DEBT_REPAYMENT' },
          select: {
            id: true,
            amount: true,
            method: true,
            reference: true,
            notes: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 25,
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.sale.groupBy({
      by: ['customerId'],
      where: {
        ...saleScope,
        customerId: { not: null },
        status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
      },
      _count: { id: true },
      _max: { createdAt: true },
    }),
    prisma.sale.findMany({
      where: {
        ...saleScope,
        customerId: { not: null },
        status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
        dueAmount: { gt: 0 },
      },
      select: saleSelect,
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const redactCustomerPii =
    session.user.store.roleSystemKey === 'CASHIER' && !canEdit && !session.user.store.isOwner;

  const countByCustomer = new Map<string, number>();
  const lastPurchaseByCustomer = new Map<string, Date>();
  for (const row of purchaseCounts) {
    if (row.customerId) {
      countByCustomer.set(row.customerId, row._count.id);
      if (row._max.createdAt) {
        lastPurchaseByCustomer.set(row.customerId, row._max.createdAt);
      }
    }
  }

  const unpaidByCustomer = new Map<string, typeof unpaidSalesList>();
  for (const sale of unpaidSalesList) {
    if (!sale.customerId) continue;
    const list = unpaidByCustomer.get(sale.customerId) ?? [];
    list.push(sale);
    unpaidByCustomer.set(sale.customerId, list);
  }

  const customersWithStats = customers.map((customer) => {
    const lastPurchaseDate = lastPurchaseByCustomer.get(customer.id) ?? null;
    const unpaidSales = unpaidByCustomer.get(customer.id) ?? [];

    const mergedMap = new Map<string, (typeof customer.sales)[number]>();
    for (const s of customer.sales) mergedMap.set(s.id, s);
    for (const s of unpaidSales) mergedMap.set(s.id, s);
    const mergedSales = Array.from(mergedMap.values()).sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
    );

    return {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      email: redactCustomerPii ? null : customer.email,
      address: redactCustomerPii ? null : customer.address,
      totalPurchases: toNumber(customer.totalPurchases),
      creditBalance: toNumber(customer.creditBalance),
      creditLimit:
        customer.creditLimit !== null && toNumber(customer.creditLimit) > 0
          ? toNumber(customer.creditLimit)
          : null,
      loyaltyPoints: customer.loyaltyPoints,
      createdAt: customer.createdAt.toISOString(),
      updatedAt: customer.updatedAt.toISOString(),
      purchaseCount: countByCustomer.get(customer.id) ?? 0,
      lastPurchaseDate: lastPurchaseDate ? lastPurchaseDate.toISOString() : null,
      recentSales: mergedSales.map((s) => ({
        id: s.id,
        invoiceNumber: s.invoiceNumber,
        totalAmount: toNumber(s.totalAmount),
        paidAmount: toNumber(s.paidAmount),
        dueAmount: toNumber(s.dueAmount),
        paymentMethod: s.paymentMethod,
        status: s.status,
        createdAt: s.createdAt.toISOString(),
      })),
      repayments: customer.salePayments.map((p) => ({
        id: p.id,
        amount: toNumber(p.amount),
        method: p.method,
        reference: p.reference,
        notes: p.notes,
        createdAt: p.createdAt.toISOString(),
      })),
    };
  });

  return (
    <CustomersClient
      initialCustomers={customersWithStats}
      userRole={session.user.role}
      canEdit={canEdit}
      canDelete={canDelete}
      canManageCredit={canManageCredit}
    />
  );
}
