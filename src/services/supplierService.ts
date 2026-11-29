import prisma from '@/lib/prisma';
import { ApiError, AuthUser } from '@/lib/apiAuth';
import {
  CreateSupplierInput,
  UpdateSupplierInput,
  RepaySupplierDebtInput,
} from '@/lib/validations';
import { roundMoney, serializePrismaData, toNumber } from '@/lib/number';
import { summarizeShiftCash } from '@/lib/shiftUtils';
import { logAudit } from '@/services/auditService';

export async function listSuppliers(search?: string | null, includeInactive = false) {
  const where: Record<string, unknown> = {};
  if (!includeInactive) {
    where.isActive = true;
  }
  if (search && search.trim()) {
    const q = search.trim();
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { contactPerson: { contains: q, mode: 'insensitive' } },
      { phone: { contains: q, mode: 'insensitive' } },
    ];
  }

  const [suppliers, poAggs] = await Promise.all([
    prisma.supplier.findMany({
      where,
      include: {
        purchaseOrders: {
          where: { status: 'RECEIVED' },
          select: {
            id: true,
            poNumber: true,
            totalAmount: true,
            dueAmount: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        payments: {
          include: {
            user: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.purchaseOrder.groupBy({
      by: ['supplierId'],
      where: { status: 'RECEIVED' },
      _sum: { totalAmount: true },
      _count: { _all: true },
    }),
  ]);

  const poStatsMap = new Map(
    poAggs.map((row) => [
      row.supplierId,
      {
        totalPurchased: roundMoney(toNumber(row._sum.totalAmount)),
        purchaseOrderCount: row._count._all,
      },
    ])
  );

  const formatted = suppliers.map((s) => {
    const stats = poStatsMap.get(s.id);
    return {
      ...s,
      creditBalance: toNumber(s.creditBalance),
      purchaseOrderCount: stats?.purchaseOrderCount ?? 0,
      totalPurchased: stats?.totalPurchased ?? 0,
    };
  });

  return serializePrismaData(formatted);
}

export async function createSupplier(input: CreateSupplierInput) {
  const supplier = await prisma.supplier.create({
    data: {
      name: input.name.trim(),
      contactPerson: input.contactPerson?.trim() || null,
      phone: input.phone?.trim() || null,
      email: input.email?.trim() || null,
      address: input.address?.trim() || null,
      notes: input.notes?.trim() || null,
      isActive: input.isActive ?? true,
    },
  });

  return serializePrismaData({
    ...supplier,
    creditBalance: toNumber(supplier.creditBalance),
    purchaseOrderCount: 0,
    totalPurchased: 0,
    purchaseOrders: [],
    payments: [],
  });
}

export async function updateSupplier(id: string, input: UpdateSupplierInput, user?: AuthUser) {
  const existing = await prisma.supplier.findUnique({ where: { id } });
  if (!existing) {
    throw new ApiError('Supplier not found', 404);
  }

  const isTogglingActive =
    input.isActive !== undefined && input.isActive !== existing.isActive;
  if (isTogglingActive) {
    if (user && user.role !== 'ADMIN') {
      throw new ApiError('Only administrators can change supplier active status', 403);
    }
    if (input.isActive === false) {
      const outstanding = roundMoney(toNumber(existing.creditBalance));
      if (outstanding > 0) {
        throw new ApiError(
          `Cannot deactivate supplier with outstanding payable balance (${outstanding} K). Settle debt first.`,
          409
        );
      }
    }
  }

  const updated = await prisma.supplier.update({
    where: { id },
    data: {
      ...(input.name !== undefined && { name: input.name.trim() }),
      ...(input.contactPerson !== undefined && {
        contactPerson: input.contactPerson?.trim() || null,
      }),
      ...(input.phone !== undefined && { phone: input.phone?.trim() || null }),
      ...(input.email !== undefined && { email: input.email?.trim() || null }),
      ...(input.address !== undefined && { address: input.address?.trim() || null }),
      ...(input.notes !== undefined && { notes: input.notes?.trim() || null }),
      ...(input.isActive !== undefined && { isActive: input.isActive }),
    },
  });

  if (isTogglingActive && user) {
    await logAudit({
      userId: user.id,
      action: 'SETTINGS_UPDATED',
      entityType: 'SUPPLIER',
      entityId: existing.id,
      summary: `${input.isActive ? 'Restored' : 'Deactivated'} supplier ${updated.name}`,
      metadata: { supplierName: updated.name, isActive: input.isActive },
    });
  }

  return serializePrismaData(updated);
}

export async function deactivateSupplier(id: string, user?: AuthUser) {
  const existing = await prisma.supplier.findUnique({ where: { id } });
  if (!existing) {
    throw new ApiError('Supplier not found', 404);
  }
  const outstanding = roundMoney(toNumber(existing.creditBalance));
  if (outstanding > 0) {
    throw new ApiError(
      `Cannot deactivate supplier with outstanding payable balance (${outstanding} K). Settle debt first.`,
      409
    );
  }

  const updated = await prisma.supplier.update({
    where: { id },
    data: { isActive: false },
  });

  if (user) {
    await logAudit({
      userId: user.id,
      action: 'SETTINGS_UPDATED',
      entityType: 'SUPPLIER',
      entityId: existing.id,
      summary: `Deactivated supplier ${existing.name}`,
      metadata: { supplierName: existing.name, deactivated: true },
    });
  }

  return serializePrismaData(updated);
}

export async function repaySupplierDebt(
  id: string,
  input: RepaySupplierDebtInput,
  user: AuthUser
) {
  const amount = roundMoney(input.amount);
  const cleanRef = input.reference?.trim() || null;

  if (input.method !== 'CASH' && !cleanRef) {
    throw new ApiError('Payment reference is required for non-cash supplier payments', 400);
  }

  const result = await prisma.$transaction(async (tx) => {
    // Lock Supplier row FOR UPDATE BEFORE reading creditBalance so previousBalance & receipt are exact
    await tx.$executeRaw`SELECT 1 FROM "Supplier" WHERE "id" = ${id} FOR UPDATE`;

    const supplier = await tx.supplier.findUnique({
      where: { id },
      select: { id: true, name: true, creditBalance: true },
    });

    if (!supplier) {
      throw new ApiError('Supplier not found', 404);
    }

    const currentPayable = roundMoney(toNumber(supplier.creditBalance));
    if (currentPayable <= 0) {
      throw new ApiError('No outstanding payable balance for this supplier', 400);
    }
    if (amount > currentPayable) {
      throw new ApiError(
        `Payment amount (${amount}) cannot exceed payable balance (${currentPayable})`,
        400
      );
    }

    // Atomically decrement creditBalance with gte guard (prevents concurrent negative balance)
    const decremented = await tx.supplier.updateMany({
      where: { id: supplier.id, creditBalance: { gte: amount } },
      data: { creditBalance: { decrement: amount } },
    });
    if (decremented.count === 0) {
      throw new ApiError(
        `Payment amount (${amount}) exceeds current outstanding payable balance`,
        409
      );
    }

    // Explicit opt-in Cash Drawer PAID_OUT (prevents silent drawer mismatch when paying from back-office safe)
    let deductedShiftId: string | null = null;
    if (input.method === 'CASH' && input.useCashDrawer) {
      const candidateShift = await tx.shift.findFirst({
        where: { userId: user.id, status: 'OPEN' },
        select: { id: true },
        orderBy: { openedAt: 'desc' },
      });

      if (!candidateShift) {
        throw new ApiError(
          'You must have an open shift to pay a supplier from the cash drawer',
          409
        );
      }

      await tx.$executeRaw`SELECT 1 FROM "Shift" WHERE "id" = ${candidateShift.id} FOR UPDATE`;
      const openShift = await tx.shift.findUnique({
        where: { id: candidateShift.id },
        include: { cashDrawerMovements: { select: { type: true, amount: true } } },
      });
      if (!openShift || openShift.status !== 'OPEN') {
        throw new ApiError(
          'You must have an open shift to pay a supplier from the cash drawer',
          409
        );
      }

      const drawerSummary = summarizeShiftCash(
        openShift.openingCash,
        openShift.cashDrawerMovements
      );
      if (amount > drawerSummary.expectedCash) {
        throw new ApiError(
          `Supplier payment amount (${amount}) exceeds available cash drawer balance (${drawerSummary.expectedCash})`,
          400
        );
      }

      await tx.cashDrawerMovement.create({
        data: {
          shiftId: openShift.id,
          userId: user.id,
          type: 'PAID_OUT',
          amount,
          reason: `Supplier payment to ${supplier.name}${input.notes ? `: ${input.notes}` : ''}`,
        },
      });
      deductedShiftId = openShift.id;
    }

    const payment = await tx.supplierPayment.create({
      data: {
        supplierId: supplier.id,
        userId: user.id,
        amount,
        method: input.method,
        reference: cleanRef,
        notes: input.notes?.trim() || null,
      },
      include: {
        user: { select: { id: true, name: true } },
      },
    });

    // FIFO-settle oldest unpaid RECEIVED Purchase Orders so PO dueAmount & AP Aging stay accurate
    const unpaidPos = await tx.purchaseOrder.findMany({
      where: {
        supplierId: supplier.id,
        status: 'RECEIVED',
        dueAmount: { gt: 0 },
      },
      select: { id: true, paidAmount: true, dueAmount: true },
      orderBy: { createdAt: 'asc' },
    });

    let remainingToSettle = amount;
    for (const po of unpaidPos) {
      if (remainingToSettle <= 0) break;
      const poDue = roundMoney(toNumber(po.dueAmount));
      const applied = roundMoney(Math.min(poDue, remainingToSettle));
      const nextDue = roundMoney(Math.max(0, poDue - applied));
      const nextPaid = roundMoney(toNumber(po.paidAmount) + applied);
      await tx.purchaseOrder.update({
        where: { id: po.id },
        data: {
          dueAmount: nextDue,
          paidAmount: nextPaid,
        },
      });
      remainingToSettle = roundMoney(remainingToSettle - applied);
    }

    const updatedSupplier = await tx.supplier.findUniqueOrThrow({
      where: { id: supplier.id },
    });

    const newCreditBalance = roundMoney(toNumber(updatedSupplier.creditBalance));

    await logAudit(
      {
        userId: user.id,
        action: 'SUPPLIER_DEBT_REPAYMENT',
        entityType: 'SUPPLIER',
        entityId: supplier.id,
        summary: `Paid ${amount} K (${input.method}) to supplier ${supplier.name} (Remaining payable: ${newCreditBalance} K)${deductedShiftId ? ' [Cash Drawer]' : ''}`,
        metadata: {
          supplierName: supplier.name,
          previousBalance: currentPayable,
          paidAmount: amount,
          newCreditBalance,
          method: input.method,
          reference: cleanRef,
          useCashDrawer: Boolean(deductedShiftId),
          shiftId: deductedShiftId,
        },
      },
      tx
    );

    return {
      supplier: updatedSupplier,
      payment,
      previousBalance: currentPayable,
      paidAmount: amount,
      newCreditBalance,
      deductedFromDrawer: Boolean(deductedShiftId),
    };
  });

  return serializePrismaData(result);
}
