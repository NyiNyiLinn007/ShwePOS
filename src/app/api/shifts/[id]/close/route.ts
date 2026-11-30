import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { ApiError, handleApiError, requirePermission, validateCsrf } from '@/lib/apiAuth';
import { canOverrideOtherShifts } from '@/lib/permissions';
import { closeShiftSchema } from '@/lib/validations';
import { roundMoney, toNumber } from '@/lib/number';
import { summarizeShiftCash } from '@/lib/shiftUtils';
import { logAudit } from '@/services/auditService';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('shifts', 'edit');
    const { id } = await params;
    const parsed = closeShiftSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const shift = await prisma.shift.findFirst({
      where: { id, storeId: user.storeId },
      select: { id: true, userId: true, status: true },
    });
    if (!shift) throw new ApiError('Shift not found', 404);
    if (shift.status !== 'OPEN') throw new ApiError('This shift is already closed', 409);
    const canOverride = canOverrideOtherShifts(
      user.store.permissions,
      user.store.isOwner,
      user.store.roleSystemKey
    );
    if (shift.userId !== user.id && !canOverride) {
      throw new ApiError('You can only close your own shift', 403);
    }

    const closed = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "Shift" WHERE "id" = ${id} AND "storeId" = ${user.storeId} FOR UPDATE`;

      const current = await tx.shift.findFirst({
        where: { id, storeId: user.storeId },
        include: { cashDrawerMovements: { select: { type: true, amount: true } } },
      });
      if (!current || current.status !== 'OPEN') {
        throw new ApiError('This shift was already closed', 409);
      }

      const summary = summarizeShiftCash(current.openingCash, current.cashDrawerMovements);
      const actualCash = parsed.data.actualCash;
      const variance = roundMoney(actualCash - summary.expectedCash);

      const closeNote = parsed.data.notes?.trim() || '';
      const mergedNotes =
        current.notes && closeNote
          ? `${current.notes} | [Close] ${closeNote}`.slice(0, 500)
          : closeNote || current.notes;

      const claimed = await tx.shift.updateMany({
        where: { id, storeId: user.storeId, status: 'OPEN' },
        data: {
          status: 'CLOSED',
          closingCash: actualCash,
          expectedCash: summary.expectedCash,
          actualCash,
          variance,
          closedAt: new Date(),
          notes: mergedNotes,
        },
      });
      if (claimed.count === 0) {
        throw new ApiError('This shift was already closed', 409);
      }

      await tx.cashDrawerMovement.create({
        data: {
          storeId: user.storeId,
          shiftId: id,
          userId: user.id,
          type: 'CLOSING',
          amount: actualCash,
          reason: 'Cashier shift closed',
        },
      });

      const updatedShift = await tx.shift.findUniqueOrThrow({
        where: { id },
        include: {
          user: { select: { id: true, name: true, email: true } },
          cashDrawerMovements: {
            select: { id: true, type: true, amount: true, reason: true, createdAt: true },
            orderBy: { createdAt: 'asc' },
          },
        },
      });

      await logAudit(
        {
          storeId: user.storeId,
          userId: user.id,
          action: 'SHIFT_CLOSED',
          entityType: 'SHIFT',
          entityId: id,
          summary: `Closed shift for ${updatedShift.user.name} — Expected: ${summary.expectedCash} K, Actual: ${actualCash} K, Variance: ${variance} K`,
          metadata: {
            shiftOwner: updatedShift.user.name,
            expectedCash: summary.expectedCash,
            actualCash,
            variance,
          },
        },
        tx
      );

      return updatedShift;
    });

    return NextResponse.json({ shift: serializeClosedShift(closed) });
  } catch (error) {
    return handleApiError(error, 'Failed to close shift');
  }
}

function serializeClosedShift(shift: {
  id: string;
  userId: string;
  openingCash: unknown;
  closingCash: unknown;
  expectedCash: unknown;
  actualCash: unknown;
  variance: unknown;
  status: string;
  openedAt: Date;
  closedAt: Date | null;
  notes: string | null;
  user: { id: string; name: string; email: string };
  cashDrawerMovements: Array<{ id: string; type: string; amount: unknown; reason: string | null; createdAt: Date }>;
}) {
  const movements = shift.cashDrawerMovements.map((movement) => ({
    ...movement,
    amount: toNumber(movement.amount),
    createdAt: movement.createdAt.toISOString(),
  }));
  const summary = summarizeShiftCash(shift.openingCash, movements);
  return {
    ...shift,
    openingCash: toNumber(shift.openingCash),
    closingCash: shift.closingCash === null ? null : toNumber(shift.closingCash),
    expectedCash: toNumber(shift.expectedCash),
    actualCash: shift.actualCash === null ? null : toNumber(shift.actualCash),
    variance: shift.variance === null ? null : toNumber(shift.variance),
    openedAt: shift.openedAt.toISOString(),
    closedAt: shift.closedAt?.toISOString() ?? null,
    summary,
    movements,
    cashDrawerMovements: movements,
  };
}
