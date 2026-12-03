import prisma from '@/lib/prisma';
import { ApiError, type AuthUser } from '@/lib/apiAuth';
import { roundMoney, serializePrismaData, toNumber } from '@/lib/number';
import { parseMyanmarDateBoundary } from '@/lib/utils';
import { summarizeShiftCash } from '@/lib/shiftUtils';
import type { CreateExpenseInput, UpdateExpenseInput } from '@/lib/validations';
import { logAudit } from '@/services/auditService';

export async function listExpenses(
  user: AuthUser,
  filters: { category?: string | null; startDate?: string | null; endDate?: string | null }
) {
  const where: Record<string, unknown> = {
    storeId: user.storeId,
  };

  if (filters.category) {
    where.category = filters.category;
  }

  if (filters.startDate || filters.endDate) {
    where.date = {};
    if (filters.startDate) {
      const start = parseMyanmarDateBoundary(filters.startDate, false);
      if (!start) throw new ApiError('Invalid startDate', 400);
      (where.date as Record<string, unknown>).gte = start;
    }
    if (filters.endDate) {
      const end = parseMyanmarDateBoundary(filters.endDate, true);
      if (!end) throw new ApiError('Invalid endDate', 400);
      (where.date as Record<string, unknown>).lte = end;
    }
  }

  const expenses = await prisma.expense.findMany({
    where,
    include: { user: { select: { id: true, name: true } } },
    orderBy: { date: 'desc' },
  });

  const categoryTotals: Record<string, number> = {};
  let totalAmount = 0;
  for (const expense of expenses) {
    const amt = toNumber(expense.amount);
    categoryTotals[expense.category] = (categoryTotals[expense.category] || 0) + amt;
    totalAmount += amt;
  }

  return {
    expenses: expenses.map((expense) => ({ ...expense, amount: toNumber(expense.amount) })),
    summary: {
      totalAmount: roundMoney(totalAmount),
      categoryTotals: Object.entries(categoryTotals).map(([cat, amount]) => ({
        category: cat,
        amount: roundMoney(amount),
      })),
      count: expenses.length,
    },
  };
}

export async function getExpenseById(id: string, user: AuthUser) {
  const expense = await prisma.expense.findFirst({
    where: { id, storeId: user.storeId },
    include: { user: { select: { id: true, name: true } } },
  });
  if (!expense) {
    throw new ApiError('Expense not found', 404);
  }
  return serializePrismaData(expense);
}

export async function createExpense(input: CreateExpenseInput, user: AuthUser) {
  const { category, amount: rawAmount, description, date, useCashDrawer } = input;
  const amount = roundMoney(rawAmount);
  const parsedDate = date
    ? (parseMyanmarDateBoundary(date, false) ?? new Date(date))
    : new Date();

  const expense = await prisma.$transaction(async (tx) => {
    let openShiftId: string | null = null;
    if (useCashDrawer) {
      const candidateShift = await tx.shift.findFirst({
        where: { storeId: user.storeId, userId: user.id, status: 'OPEN' },
        select: { id: true },
        orderBy: { openedAt: 'desc' },
      });
      if (!candidateShift) {
        throw new ApiError(
          'You must have an open shift to pay an expense from the cash drawer',
          409
        );
      }
      await tx.$executeRaw`SELECT 1 FROM "Shift" WHERE "id" = ${candidateShift.id} AND "storeId" = ${user.storeId} FOR UPDATE`;
      const openShift = await tx.shift.findFirst({
        where: { id: candidateShift.id, storeId: user.storeId },
        include: { cashDrawerMovements: { select: { type: true, amount: true } } },
      });
      if (!openShift || openShift.status !== 'OPEN') {
        throw new ApiError(
          'You must have an open shift to pay an expense from the cash drawer',
          409
        );
      }
      const summary = summarizeShiftCash(openShift.openingCash, openShift.cashDrawerMovements);
      if (amount > summary.expectedCash) {
        throw new ApiError(
          `Expense amount (${amount}) exceeds available cash drawer balance (${summary.expectedCash})`,
          400
        );
      }
      openShiftId = openShift.id;
    }

    const created = await tx.expense.create({
      data: {
        storeId: user.storeId,
        category,
        amount,
        description: description || null,
        userId: user.id,
        date: parsedDate,
      },
      include: { user: { select: { id: true, name: true } } },
    });

    if (openShiftId) {
      await tx.cashDrawerMovement.create({
        data: {
          storeId: user.storeId,
          shiftId: openShiftId,
          expenseId: created.id,
          userId: user.id,
          type: 'PAID_OUT',
          amount,
          reason: `Expense (${category})${description ? `: ${description}` : ''}`,
        },
      });
    }

    await logAudit(
      {
        storeId: user.storeId,
        userId: user.id,
        action: 'EXPENSE_CREATED',
        entityType: 'EXPENSE',
        entityId: created.id,
        summary: `Recorded ${category} expense of ${amount} K${openShiftId ? ' (paid from cash drawer)' : ''}`,
        metadata: {
          category,
          amount,
          description: description || null,
          useCashDrawer: Boolean(openShiftId),
          shiftId: openShiftId,
        },
      },
      tx
    );

    return created;
  });

  return serializePrismaData(expense);
}

export async function updateExpense(id: string, input: UpdateExpenseInput, user: AuthUser) {
  const { category, amount, description, date } = input;
  const cleanAmount = amount !== undefined ? roundMoney(amount) : undefined;

  const expense = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT 1 FROM "Expense" WHERE "id" = ${id} AND "storeId" = ${user.storeId} FOR UPDATE`;

    const existing = await tx.expense.findFirst({
      where: { id, storeId: user.storeId },
      include: {
        cashDrawerMovements: {
          select: { id: true, shiftId: true, type: true, amount: true },
        },
      },
    });
    if (!existing) {
      throw new ApiError('Expense not found', 404);
    }

    const prevAmount = roundMoney(toNumber(existing.amount));
    const nextAmount = cleanAmount !== undefined ? cleanAmount : prevAmount;
    const amountDelta = roundMoney(nextAmount - prevAmount);
    const nextCategory = category !== undefined ? category : existing.category;
    const nextDescription =
      description !== undefined ? description || null : existing.description;

    if (existing.cashDrawerMovements.length > 0) {
      const shiftIds = [
        ...new Set(
          existing.cashDrawerMovements
            .map((m) => m.shiftId)
            .filter((sid): sid is string => Boolean(sid))
        ),
      ].sort();
      for (const shiftId of shiftIds) {
        await tx.$executeRaw`SELECT 1 FROM "Shift" WHERE "id" = ${shiftId} AND "storeId" = ${user.storeId} FOR UPDATE`;
      }

      const linkedShifts =
        shiftIds.length > 0
          ? await tx.shift.findMany({
              where: { storeId: user.storeId, id: { in: shiftIds } },
              include: { cashDrawerMovements: { select: { type: true, amount: true } } },
            })
          : [];
      const shiftMap = new Map(linkedShifts.map((s) => [s.id, s]));

      for (const movement of existing.cashDrawerMovements) {
        if (!movement.shiftId) continue;
        const shift = shiftMap.get(movement.shiftId);
        if (!shift) continue;
        if (Math.abs(amountDelta) > 0.005) {
          if (shift.status !== 'OPEN') {
            throw new ApiError(
              'Cannot change the amount of an expense linked to a closed shift',
              409
            );
          }
          if (amountDelta > 0) {
            const summary = summarizeShiftCash(shift.openingCash, shift.cashDrawerMovements);
            if (amountDelta > summary.expectedCash) {
              throw new ApiError(
                `Additional expense amount (${amountDelta}) exceeds available cash drawer balance (${summary.expectedCash})`,
                400
              );
            }
          }
        }
        if (shift.status === 'OPEN') {
          await tx.cashDrawerMovement.update({
            where: { id: movement.id },
            data: {
              amount: nextAmount,
              reason: `Expense (${nextCategory})${nextDescription ? `: ${nextDescription}` : ''}`,
            },
          });
        }
      }
    }

    const updated = await tx.expense.update({
      where: { id: existing.id },
      data: {
        ...(category !== undefined && { category }),
        ...(cleanAmount !== undefined && { amount: cleanAmount }),
        ...(description !== undefined && { description: description || null }),
        ...(date !== undefined && {
          date: parseMyanmarDateBoundary(date, false) ?? new Date(date),
        }),
      },
      include: { user: { select: { id: true, name: true } } },
    });

    await logAudit(
      {
        storeId: user.storeId,
        userId: user.id,
        action: 'EXPENSE_UPDATED',
        entityType: 'EXPENSE',
        entityId: updated.id,
        summary: `Updated expense ${updated.category} (${prevAmount} K -> ${toNumber(updated.amount)} K)`,
        metadata: {
          previousCategory: existing.category,
          nextCategory: updated.category,
          previousAmount: prevAmount,
          nextAmount: toNumber(updated.amount),
          syncedDrawerMovements: existing.cashDrawerMovements.length,
        },
      },
      tx
    );

    return updated;
  });

  return serializePrismaData(expense);
}

export async function deleteExpense(id: string, user: AuthUser) {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT 1 FROM "Expense" WHERE "id" = ${id} AND "storeId" = ${user.storeId} FOR UPDATE`;

    const existing = await tx.expense.findFirst({
      where: { id, storeId: user.storeId },
      include: { cashDrawerMovements: { select: { id: true, shiftId: true } } },
    });
    if (!existing) {
      throw new ApiError('Expense not found', 404);
    }

    const shiftIds = [
      ...new Set(
        existing.cashDrawerMovements
          .map((m) => m.shiftId)
          .filter((sid): sid is string => Boolean(sid))
      ),
    ].sort();
    for (const shiftId of shiftIds) {
      await tx.$executeRaw`SELECT 1 FROM "Shift" WHERE "id" = ${shiftId} AND "storeId" = ${user.storeId} FOR UPDATE`;
    }

    const linkedShifts =
      shiftIds.length > 0
        ? await tx.shift.findMany({
            where: { storeId: user.storeId, id: { in: shiftIds } },
            select: { id: true, status: true },
          })
        : [];
    if (linkedShifts.some((s) => s.status !== 'OPEN')) {
      throw new ApiError('Cannot delete an expense linked to a closed shift', 409);
    }
    const openShiftIdSet = new Set(
      linkedShifts.filter((s) => s.status === 'OPEN').map((s) => s.id)
    );

    const openMovementIds = existing.cashDrawerMovements
      .filter((m) => m.shiftId !== null && openShiftIdSet.has(m.shiftId))
      .map((m) => m.id);
    if (openMovementIds.length > 0) {
      await tx.cashDrawerMovement.deleteMany({
        where: { storeId: user.storeId, id: { in: openMovementIds } },
      });
    }

    await tx.expense.delete({ where: { id: existing.id } });

    await logAudit(
      {
        storeId: user.storeId,
        userId: user.id,
        action: 'EXPENSE_DELETED',
        entityType: 'EXPENSE',
        entityId: existing.id,
        summary: `Deleted ${existing.category} expense of ${toNumber(existing.amount)} K`,
        metadata: {
          category: existing.category,
          amount: toNumber(existing.amount),
          description: existing.description,
          reversedOpenDrawerMovements: openMovementIds.length,
        },
      },
      tx
    );
  });

  return { success: true, message: 'Expense deleted' };
}
