import prisma from '@/lib/prisma';
import { ApiError, type AuthUser } from '@/lib/apiAuth';
import {
  canManageCustomerCredit,
  canViewAllStoreSales,
  hasCapability,
  hasModulePermission,
} from '@/lib/permissions';
import { assertPlanFeature } from '@/lib/plans';
import { roundMoney, serializePrismaData, toNumber } from '@/lib/number';
import type {
  CreateCustomerInput,
  RepayCustomerDebtInput,
  UpdateCustomerInput,
} from '@/lib/validations';
import { logAudit } from '@/services/auditService';

const MAX_SEARCH_LENGTH = 100;

export async function listCustomers(
  user: AuthUser,
  params: { search?: string; page?: number; limit?: number }
) {
  const canViewCustomers = hasModulePermission(
    user.store.permissions,
    'customers',
    'view',
    user.store.isOwner
  );
  const canUsePos = hasModulePermission(
    user.store.permissions,
    'pos',
    'view',
    user.store.isOwner
  );
  if (!canViewCustomers && !canUsePos) {
    throw new ApiError(
      'Your role does not have permission to view customers',
      403,
      'ROLE_PERMISSION_DENIED'
    );
  }

  const search = (params.search || '').trim().slice(0, MAX_SEARCH_LENGTH);
  const page = Math.max(1, params.page || 1);
  const limit = Math.min(20, Math.max(1, params.limit || 10));
  const where = search
    ? {
        storeId: user.storeId,
        OR: [
          { name: { contains: search, mode: 'insensitive' as const } },
          { phone: { contains: search, mode: 'insensitive' as const } },
          { email: { contains: search, mode: 'insensitive' as const } },
        ],
      }
    : { storeId: user.storeId };

  if (!canViewCustomers || user.store.roleSystemKey === 'CASHIER') {
    const customers = await prisma.customer.findMany({
      where,
      select: {
        id: true,
        name: true,
        phone: true,
        loyaltyPoints: true,
        creditBalance: true,
        creditLimit: true,
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return customers.map((c) => ({
      ...c,
      creditBalance: Number(c.creditBalance),
      creditLimit: c.creditLimit !== null ? Number(c.creditLimit) : null,
    }));
  }

  const customers = await prisma.customer.findMany({
    where,
    select: {
      id: true,
      name: true,
      phone: true,
      email: true,
      address: true,
      totalPurchases: true,
      creditBalance: true,
      creditLimit: true,
      loyaltyPoints: true,
      createdAt: true,
      updatedAt: true,
      sales: {
        where: { storeId: user.storeId, status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] } },
        select: { createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
    },
    orderBy: { createdAt: 'desc' },
    skip: (page - 1) * limit,
    take: limit,
  });

  const customerIds = customers.map((c) => c.id);
  const purchaseCounts =
    customerIds.length > 0
      ? await prisma.sale.groupBy({
          by: ['customerId'],
          where: {
            storeId: user.storeId,
            customerId: { in: customerIds },
            status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
          },
          _count: { id: true },
        })
      : [];
  const purchaseCountMap = new Map<string, number>();
  for (const row of purchaseCounts) {
    if (row.customerId) {
      purchaseCountMap.set(row.customerId, row._count.id);
    }
  }

  return customers.map((customer) => {
    const lastSale = customer.sales[0] || null;
    return {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
      address: customer.address,
      totalPurchases: Number(customer.totalPurchases),
      creditBalance: Number(customer.creditBalance),
      creditLimit: customer.creditLimit !== null ? Number(customer.creditLimit) : null,
      loyaltyPoints: customer.loyaltyPoints,
      createdAt: customer.createdAt,
      updatedAt: customer.updatedAt,
      purchaseCount: purchaseCountMap.get(customer.id) ?? 0,
      lastPurchaseDate: lastSale?.createdAt || null,
      sales: undefined,
    };
  });
}

export async function createCustomer(input: CreateCustomerInput, user: AuthUser) {
  const canEditCustomers = hasModulePermission(
    user.store.permissions,
    'customers',
    'edit',
    user.store.isOwner
  );
  const canSellPos = hasModulePermission(
    user.store.permissions,
    'pos',
    'edit',
    user.store.isOwner
  );
  if (!canEditCustomers && !canSellPos) {
    throw new ApiError(
      'Your role does not have permission to create customers',
      403,
      'ROLE_PERMISSION_DENIED'
    );
  }

  const name = input.name.trim();
  const phone = input.phone?.trim() || null;

  if (phone) {
    const existingPhone = await prisma.customer.findUnique({
      where: { storeId_phone: { storeId: user.storeId, phone } },
    });
    if (existingPhone) {
      throw new ApiError('A customer with this phone number already exists', 409);
    }
  }

  const canSetCreditLimit = canManageCustomerCredit(
    user.store.permissions,
    user.store.isOwner,
    user.store.roleSystemKey
  );
  const wantsPositiveCreditLimit =
    input.creditLimit !== undefined && input.creditLimit !== null && input.creditLimit > 0;
  if (wantsPositiveCreditLimit && canSetCreditLimit) {
    assertPlanFeature(user.store.planFeatures, 'creditLedger');
  }

  const customer = await prisma.customer.create({
    data: {
      storeId: user.storeId,
      name,
      phone,
      email: input.email?.trim() || null,
      address: input.address?.trim() || null,
      creditLimit: canSetCreditLimit && wantsPositiveCreditLimit ? input.creditLimit : null,
    },
  });

  return {
    ...customer,
    totalPurchases: Number(customer.totalPurchases),
    creditBalance: Number(customer.creditBalance),
    creditLimit: customer.creditLimit !== null ? Number(customer.creditLimit) : null,
  };
}

export async function getCustomerById(id: string, user: AuthUser) {
  const canViewAllSales = canViewAllStoreSales(
    user.store.permissions,
    user.store.isOwner,
    user.store.roleSystemKey
  );
  const canViewCost = hasCapability(
    user.store.permissions,
    'viewCostAndProfit',
    user.store.isOwner
  );

  const customer = await prisma.customer.findFirst({
    where: { id, storeId: user.storeId },
    include: {
      sales: {
        where: canViewAllSales
          ? { storeId: user.storeId }
          : { storeId: user.storeId, userId: user.id },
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
                select: { name: true, nameMm: true, sku: true },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      },
      salePayments: {
        where: { storeId: user.storeId, type: 'DEBT_REPAYMENT' },
        orderBy: { createdAt: 'desc' },
        take: 25,
      },
    },
  });

  if (!customer) {
    throw new ApiError('Customer not found', 404);
  }

  const serialized = serializePrismaData(customer);
  if (user.store.roleSystemKey === 'CASHIER' && !canViewAllSales) {
    return {
      ...serialized,
      email: null,
      address: null,
    };
  }
  return serialized;
}

export async function updateCustomer(id: string, input: UpdateCustomerInput, user: AuthUser) {
  const name = input.name !== undefined ? input.name.trim() : undefined;
  const phone = input.phone !== undefined ? input.phone?.trim() || null : undefined;
  const email = input.email !== undefined ? input.email?.trim() || null : undefined;
  const address = input.address !== undefined ? input.address?.trim() || null : undefined;

  const existing = await prisma.customer.findFirst({
    where: { id, storeId: user.storeId },
  });
  if (!existing) {
    throw new ApiError('Customer not found', 404);
  }

  if (phone && phone !== existing.phone) {
    const phoneExists = await prisma.customer.findUnique({
      where: { storeId_phone: { storeId: user.storeId, phone } },
    });
    if (phoneExists) {
      throw new ApiError('A customer with this phone number already exists', 409);
    }
  }

  const canEditCreditLimit = canManageCustomerCredit(
    user.store.permissions,
    user.store.isOwner,
    user.store.roleSystemKey
  );
  const nextCreditLimit =
    input.creditLimit !== undefined
      ? input.creditLimit !== null && input.creditLimit > 0
        ? input.creditLimit
        : null
      : undefined;
  const existingCreditLimit =
    existing.creditLimit !== null ? toNumber(existing.creditLimit) : null;
  if (
    nextCreditLimit !== undefined &&
    nextCreditLimit !== existingCreditLimit &&
    !canEditCreditLimit
  ) {
    throw new ApiError(
      'Your role does not permit modifying customer credit limits',
      403,
      'ROLE_PERMISSION_DENIED'
    );
  }
  if (
    nextCreditLimit !== undefined &&
    nextCreditLimit !== null &&
    nextCreditLimit > 0 &&
    nextCreditLimit !== existingCreditLimit
  ) {
    assertPlanFeature(user.store.planFeatures, 'creditLedger');
  }

  const customer = await prisma.customer.update({
    where: { id: existing.id },
    data: {
      ...(name !== undefined && { name: name || existing.name }),
      ...(phone !== undefined && { phone }),
      ...(email !== undefined && { email }),
      ...(address !== undefined && { address }),
      ...(canEditCreditLimit && nextCreditLimit !== undefined && {
        creditLimit: nextCreditLimit,
      }),
    },
  });

  return serializePrismaData(customer);
}

export async function deleteCustomer(id: string, user: AuthUser) {
  const existing = await prisma.customer.findFirst({
    where: { id, storeId: user.storeId },
    include: {
      sales: { select: { id: true }, take: 1 },
      salePayments: { select: { id: true }, take: 1 },
    },
  });
  if (!existing) {
    throw new ApiError('Customer not found', 404);
  }

  if (
    existing.sales.length > 0 ||
    Number(existing.creditBalance) > 0 ||
    existing.salePayments.length > 0
  ) {
    throw new ApiError(
      'Cannot delete customer with existing sales, repayments, or outstanding credit balance.',
      400
    );
  }

  await prisma.customer.delete({ where: { id: existing.id } });
  return { message: 'Customer deleted successfully' };
}

export async function repayCustomerDebt(
  id: string,
  input: RepayCustomerDebtInput,
  user: AuthUser
) {
  const amount = roundMoney(input.amount);
  const cleanRef = input.reference?.trim() || null;

  if (input.method !== 'CASH' && !cleanRef) {
    throw new ApiError('Payment reference is required for non-cash repayments', 400);
  }

  const result = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT 1 FROM "Customer" WHERE "id" = ${id} AND "storeId" = ${user.storeId} FOR UPDATE`;

    const customer = await tx.customer.findFirst({
      where: { id, storeId: user.storeId },
      select: { id: true, name: true, creditBalance: true },
    });
    if (!customer) {
      throw new ApiError('Customer not found', 404);
    }

    const currentDebt = roundMoney(toNumber(customer.creditBalance));
    if (currentDebt <= 0) {
      throw new ApiError('Customer has no outstanding credit balance', 400);
    }
    if (amount > currentDebt) {
      throw new ApiError(
        `Repayment amount (${amount}) cannot exceed outstanding balance (${currentDebt})`,
        400
      );
    }

    const updated = await tx.customer.updateMany({
      where: { id: customer.id, storeId: user.storeId, creditBalance: { gte: amount } },
      data: { creditBalance: { decrement: amount } },
    });
    if (updated.count === 0) {
      throw new ApiError(
        `Repayment amount (${amount}) exceeds current outstanding balance`,
        409
      );
    }

    let activeShiftId: string | null = null;
    if (input.method === 'CASH') {
      const candidateShift = await tx.shift.findFirst({
        where: { storeId: user.storeId, userId: user.id, status: 'OPEN' },
        select: { id: true },
        orderBy: { openedAt: 'desc' },
      });

      if (candidateShift) {
        await tx.$executeRaw`SELECT 1 FROM "Shift" WHERE "id" = ${candidateShift.id} AND "storeId" = ${user.storeId} FOR UPDATE`;
        const lockedShift = await tx.shift.findFirst({
          where: { id: candidateShift.id, storeId: user.storeId },
          select: { id: true, status: true },
        });
        if (lockedShift && lockedShift.status === 'OPEN') {
          activeShiftId = lockedShift.id;
          await tx.cashDrawerMovement.create({
            data: {
              storeId: user.storeId,
              shiftId: lockedShift.id,
              userId: user.id,
              type: 'PAID_IN',
              amount,
              reason: `Credit repayment from ${customer.name}${input.notes ? `: ${input.notes}` : ''}`,
            },
          });
        }
      }
      const canAcceptOffShiftCash = canManageCustomerCredit(
        user.store.permissions,
        user.store.isOwner,
        user.store.roleSystemKey
      );
      if (!activeShiftId && !canAcceptOffShiftCash) {
        throw new ApiError(
          'Open a cashier shift before accepting cash debt repayments',
          409
        );
      }
    }

    const unpaidSales = await tx.sale.findMany({
      where: {
        storeId: user.storeId,
        customerId: customer.id,
        status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
        dueAmount: { gt: 0 },
      },
      select: { id: true, invoiceNumber: true, dueAmount: true },
      orderBy: { createdAt: 'asc' },
    });

    const trimmedNotes = input.notes?.trim() || null;
    const createdPayments: Array<Awaited<ReturnType<typeof tx.salePayment.create>>> = [];
    const allocatedSales: Array<{
      saleId: string;
      invoiceNumber: string;
      appliedAmount: number;
      nextDue: number;
    }> = [];

    let remainingToAllocate = amount;
    for (const unpaidSale of unpaidSales) {
      if (remainingToAllocate <= 0) break;
      const saleDue = roundMoney(toNumber(unpaidSale.dueAmount));
      const applied = roundMoney(Math.min(saleDue, remainingToAllocate));
      if (applied <= 0) continue;
      const nextDue = roundMoney(Math.max(0, saleDue - applied));

      await tx.sale.update({
        where: { id: unpaidSale.id },
        data: {
          dueAmount: nextDue,
          paymentStatus: nextDue <= 0 ? 'PAID' : 'PARTIAL',
        },
      });

      const saleNote = trimmedNotes
        ? `[${unpaidSale.invoiceNumber}] ${trimmedNotes}`.slice(0, 500)
        : `[${unpaidSale.invoiceNumber}]`;

      const linkedPayment = await tx.salePayment.create({
        data: {
          storeId: user.storeId,
          saleId: unpaidSale.id,
          customerId: customer.id,
          userId: user.id,
          shiftId: activeShiftId,
          method: input.method,
          amount: applied,
          reference: cleanRef,
          type: 'DEBT_REPAYMENT',
          notes: saleNote,
        },
      });

      createdPayments.push(linkedPayment);
      allocatedSales.push({
        saleId: unpaidSale.id,
        invoiceNumber: unpaidSale.invoiceNumber,
        appliedAmount: applied,
        nextDue,
      });
      remainingToAllocate = roundMoney(remainingToAllocate - applied);
    }

    if (remainingToAllocate > 0 || createdPayments.length === 0) {
      const unlinkedAmount = createdPayments.length === 0 ? amount : remainingToAllocate;
      const unlinkedPayment = await tx.salePayment.create({
        data: {
          storeId: user.storeId,
          customerId: customer.id,
          userId: user.id,
          shiftId: activeShiftId,
          method: input.method,
          amount: unlinkedAmount,
          reference: cleanRef,
          type: 'DEBT_REPAYMENT',
          notes: trimmedNotes,
        },
      });
      createdPayments.push(unlinkedPayment);
    }

    const primaryPayment = {
      ...createdPayments[0],
      amount,
      notes: trimmedNotes,
    };

    const updatedCustomer = await tx.customer.findUniqueOrThrow({
      where: { id: customer.id },
    });

    const newCreditBalance = roundMoney(toNumber(updatedCustomer.creditBalance));

    await logAudit(
      {
        storeId: user.storeId,
        userId: user.id,
        action: 'CUSTOMER_DEBT_REPAYMENT',
        entityType: 'CUSTOMER',
        entityId: customer.id,
        summary: `Received ${amount} K (${input.method}) debt repayment from ${customer.name} (Remaining: ${newCreditBalance} K)`,
        metadata: {
          customerName: customer.name,
          previousBalance: currentDebt,
          paidAmount: amount,
          newCreditBalance,
          method: input.method,
          reference: cleanRef,
          allocatedSales,
        },
      },
      tx
    );

    return {
      customer: updatedCustomer,
      payment: primaryPayment,
      payments: createdPayments,
      allocatedSales,
      previousBalance: currentDebt,
      paidAmount: amount,
      newCreditBalance,
      receivedBy: user.name,
    };
  });

  return serializePrismaData(result);
}

/**
 * Reconciles Customer.creditBalance & Sale.dueAmount by replaying each customer's
 * chronological AR event stream (Credit Sales -> Debt Repayments -> Refund/Void Adjustments).
 */
export async function reconcileStoreCustomerCredits(user: AuthUser) {
  if (
    !canManageCustomerCredit(
      user.store.permissions,
      user.store.isOwner,
      user.store.roleSystemKey
    )
  ) {
    throw new ApiError(
      'Your role does not permit reconciling store-wide customer credit ledgers',
      403,
      'ROLE_PERMISSION_DENIED'
    );
  }

  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT "id" FROM "Customer" WHERE "storeId" = ${user.storeId} ORDER BY "id" FOR UPDATE`;

      const customers = await tx.customer.findMany({
        where: { storeId: user.storeId },
        select: {
          id: true,
          name: true,
          creditBalance: true,
          creditLimit: true,
          sales: {
            where: { storeId: user.storeId },
            select: {
              id: true,
              subtotal: true,
              discountAmount: true,
              taxAmount: true,
              totalAmount: true,
              paidAmount: true,
              changeAmount: true,
              dueAmount: true,
              paymentMethod: true,
              paymentStatus: true,
              status: true,
              createdAt: true,
              payments: {
                where: { storeId: user.storeId, type: 'CHECKOUT', method: 'CREDIT' },
                select: { amount: true },
              },
              adjustments: {
                where: { storeId: user.storeId },
                select: { id: true, amount: true, createdAt: true },
                orderBy: { createdAt: 'asc' },
              },
            },
            orderBy: { createdAt: 'asc' },
          },
          salePayments: {
            where: { storeId: user.storeId, type: 'DEBT_REPAYMENT' },
            select: { id: true, saleId: true, amount: true, createdAt: true },
            orderBy: { createdAt: 'asc' },
          },
        },
      });

      let updatedCustomers = 0;
      let updatedSales = 0;
      let totalOutstandingCredit = 0;

      for (const customer of customers) {
        type ArEvent =
          | { at: number; order: 0; kind: 'SALE'; saleId: string; origCredit: number }
          | { at: number; order: 1; kind: 'REPAY'; saleId: string | null; amount: number }
          | { at: number; order: 2; kind: 'ADJUST'; saleId: string; amount: number };

        const events: ArEvent[] = [];
        const origCreditBySale = new Map<string, number>();

        for (const sale of customer.sales) {
          const creditLegsSum = roundMoney(
            sale.payments.reduce((sum, p) => sum + toNumber(p.amount), 0)
          );
          let origCredit = creditLegsSum;
          if (origCredit <= 0) {
            const origTotal = roundMoney(
              Math.max(
                0,
                toNumber(sale.subtotal) - toNumber(sale.discountAmount) + toNumber(sale.taxAmount)
              )
            );
            const netPaidAtCheckout = roundMoney(
              Math.max(0, toNumber(sale.paidAmount) - toNumber(sale.changeAmount))
            );
            origCredit = roundMoney(Math.max(0, origTotal - netPaidAtCheckout));
          }
          origCreditBySale.set(sale.id, origCredit);

          const isLegacyReversedWithoutAdj =
            (sale.status === 'VOIDED' || sale.status === 'REFUNDED') &&
            sale.adjustments.length === 0;

          if (origCredit > 0 && !isLegacyReversedWithoutAdj) {
            events.push({
              at: sale.createdAt.getTime(),
              order: 0,
              kind: 'SALE',
              saleId: sale.id,
              origCredit,
            });
            for (const adj of sale.adjustments) {
              const adjAmt = roundMoney(toNumber(adj.amount));
              if (adjAmt > 0) {
                events.push({
                  at: adj.createdAt.getTime(),
                  order: 2,
                  kind: 'ADJUST',
                  saleId: sale.id,
                  amount: adjAmt,
                });
              }
            }
          }
        }

        for (const rep of customer.salePayments) {
          const amt = roundMoney(toNumber(rep.amount));
          if (amt > 0) {
            events.push({
              at: rep.createdAt.getTime(),
              order: 1,
              kind: 'REPAY',
              saleId: rep.saleId ?? null,
              amount: amt,
            });
          }
        }

        events.sort((a, b) => a.at - b.at || a.order - b.order);

        const openSaleIds: string[] = [];
        const saleDueMap = new Map<string, number>();
        const saleRepaidMap = new Map<string, number>();

        for (const ev of events) {
          if (ev.kind === 'SALE') {
            openSaleIds.push(ev.saleId);
            saleDueMap.set(ev.saleId, ev.origCredit);
          } else if (ev.kind === 'REPAY') {
            let rem = ev.amount;
            if (ev.saleId) {
              const linkedDue = saleDueMap.get(ev.saleId) ?? 0;
              if (linkedDue > 0) {
                const applied = roundMoney(Math.min(linkedDue, rem));
                saleDueMap.set(ev.saleId, roundMoney(Math.max(0, linkedDue - applied)));
                saleRepaidMap.set(
                  ev.saleId,
                  roundMoney((saleRepaidMap.get(ev.saleId) ?? 0) + applied)
                );
                rem = roundMoney(rem - applied);
              }
            }
            for (const sid of openSaleIds) {
              if (rem <= 0) break;
              const due = saleDueMap.get(sid) ?? 0;
              if (due <= 0) continue;
              const applied = roundMoney(Math.min(due, rem));
              saleDueMap.set(sid, roundMoney(Math.max(0, due - applied)));
              saleRepaidMap.set(sid, roundMoney((saleRepaidMap.get(sid) ?? 0) + applied));
              rem = roundMoney(rem - applied);
            }
          } else if (ev.kind === 'ADJUST') {
            const due = saleDueMap.get(ev.saleId) ?? 0;
            if (due > 0) {
              const debtReduction = roundMoney(Math.min(due, ev.amount));
              saleDueMap.set(ev.saleId, roundMoney(Math.max(0, due - debtReduction)));
            }
          }
        }

        let trueCreditBalance = 0;
        for (const sale of customer.sales) {
          const isActive = sale.status === 'COMPLETED' || sale.status === 'PARTIALLY_REFUNDED';
          const expectedDue = isActive ? roundMoney(saleDueMap.get(sale.id) ?? 0) : 0;
          trueCreditBalance = roundMoney(trueCreditBalance + expectedDue);

          if (isActive) {
            const origCredit = origCreditBySale.get(sale.id) ?? 0;
            const repaidOnSale = saleRepaidMap.get(sale.id) ?? 0;
            const netUpfront = roundMoney(
              Math.max(0, toNumber(sale.paidAmount) - toNumber(sale.changeAmount))
            );
            const expectedPaymentStatus =
              expectedDue <= 0
                ? 'PAID'
                : netUpfront > 0 || repaidOnSale > 0
                  ? 'PARTIAL'
                  : 'PENDING';

            const currentDue = roundMoney(toNumber(sale.dueAmount));
            if (
              Math.abs(currentDue - expectedDue) > 0.009 ||
              (origCredit > 0 && sale.paymentStatus !== expectedPaymentStatus)
            ) {
              await tx.sale.update({
                where: { id: sale.id },
                data: {
                  dueAmount: expectedDue,
                  paymentStatus: expectedPaymentStatus,
                },
              });
              updatedSales += 1;
            }
          } else {
            const origCredit = origCreditBySale.get(sale.id) ?? 0;
            const currentDue = roundMoney(toNumber(sale.dueAmount));
            if (currentDue > 0.009 || (origCredit > 0 && sale.paymentStatus !== 'REVERSED')) {
              await tx.sale.update({
                where: { id: sale.id },
                data: {
                  dueAmount: 0,
                  paymentStatus: 'REVERSED',
                },
              });
              updatedSales += 1;
            }
          }
        }

        totalOutstandingCredit = roundMoney(totalOutstandingCredit + trueCreditBalance);

        const currentBalance = roundMoney(toNumber(customer.creditBalance));
        const hasZeroLimitBug =
          customer.creditLimit !== null && toNumber(customer.creditLimit) === 0;

        if (Math.abs(currentBalance - trueCreditBalance) > 0.009 || hasZeroLimitBug) {
          await tx.customer.update({
            where: { id: customer.id },
            data: {
              creditBalance: trueCreditBalance,
              ...(hasZeroLimitBug && { creditLimit: null }),
            },
          });
          updatedCustomers += 1;
        }
      }

      await logAudit(
        {
          storeId: user.storeId,
          userId: user.id,
          action: 'CUSTOMER_CREDIT_RECONCILED',
          entityType: 'CUSTOMER',
          summary: `Reconciled credit balances across ${customers.length} customer(s): ${updatedCustomers} updated, ${updatedSales} sale(s) synced, total receivable ${totalOutstandingCredit} K`,
          metadata: {
            totalCustomers: customers.length,
            updatedCustomers,
            updatedSales,
            totalOutstandingCredit,
          },
        },
        tx
      );

      return {
        totalCustomers: customers.length,
        updatedCustomers,
        updatedSales,
        totalOutstandingCredit,
      };
    },
    { maxWait: 10_000, timeout: 30_000 }
  );
}
