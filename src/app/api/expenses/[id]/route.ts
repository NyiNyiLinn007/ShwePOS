import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { ApiError, requirePermission, handleApiError, validateCsrf } from '@/lib/apiAuth';
import { updateExpenseSchema } from '@/lib/validations';
import { roundMoney, serializePrismaData, toNumber } from '@/lib/number';
import { parseMyanmarDateBoundary } from '@/lib/utils';
import { summarizeShiftCash } from '@/lib/shiftUtils';
import { logAudit } from '@/services/auditService';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission('expenses', 'view');

    const { id } = await params;
    const expense = await prisma.expense.findFirst({
      where: { id, storeId: user.storeId },
      include: {
        user: { select: { id: true, name: true } },
      },
    });

    if (!expense) {
      return NextResponse.json({ error: 'Expense not found' }, { status: 404 });
    }

    return NextResponse.json(serializePrismaData(expense));
  } catch (error) {
    return handleApiError(error, 'Failed to fetch expense');
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('expenses', 'edit');

    const { id } = await params;
    const parsed = updateExpenseSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    const { category, amount, description, date } = parsed.data;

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
                include: {
                  cashDrawerMovements: { select: { type: true, amount: true } },
                },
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
        include: {
          user: { select: { id: true, name: true } },
        },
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

    return NextResponse.json(serializePrismaData(expense));
  } catch (error) {
    return handleApiError(error, 'Failed to update expense');
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('expenses', 'delete');

    const { id } = await params;

    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "Expense" WHERE "id" = ${id} AND "storeId" = ${user.storeId} FOR UPDATE`;

      const existing = await tx.expense.findFirst({
        where: { id, storeId: user.storeId },
        include: {
          cashDrawerMovements: {
            select: { id: true, shiftId: true },
          },
        },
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
        throw new ApiError(
          'Cannot delete an expense linked to a closed shift',
          409
        );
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

    return NextResponse.json({ success: true, message: 'Expense deleted' });
  } catch (error) {
    return handleApiError(error, 'Failed to delete expense');
  }
}
