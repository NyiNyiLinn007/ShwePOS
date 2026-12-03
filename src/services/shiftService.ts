import prisma from '@/lib/prisma';
import { ApiError, type AuthUser } from '@/lib/apiAuth';
import { canOverrideOtherShifts, canViewAllStoreShifts } from '@/lib/permissions';
import { roundMoney, toNumber } from '@/lib/number';
import { summarizeShiftCash } from '@/lib/shiftUtils';
import type {
  CloseShiftInput,
  OpenShiftInput,
  ShiftCashMovementInput,
} from '@/lib/validations';
import { logAudit } from '@/services/auditService';

const shiftDetailInclude = {
  user: { select: { id: true, name: true, email: true } },
  cashDrawerMovements: {
    select: { id: true, type: true, amount: true, reason: true, createdAt: true },
    orderBy: { createdAt: 'asc' as const },
  },
};

function serializeShift(
  shift: {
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
    cashDrawerMovements: Array<{
      id: string;
      type: string;
      amount: unknown;
      reason: string | null;
      createdAt: Date;
    }>;
  },
  includeCashDrawerMovementsAlias = false
) {
  const movements = shift.cashDrawerMovements.map((movement) => ({
    ...movement,
    amount: toNumber(movement.amount),
    createdAt: movement.createdAt.toISOString(),
  }));
  const summary = summarizeShiftCash(shift.openingCash, movements);

  return {
    id: shift.id,
    userId: shift.userId,
    user: shift.user,
    openingCash: toNumber(shift.openingCash),
    closingCash: shift.closingCash === null ? null : toNumber(shift.closingCash),
    expectedCash: shift.status === 'OPEN' ? summary.expectedCash : toNumber(shift.expectedCash),
    actualCash: shift.actualCash === null ? null : toNumber(shift.actualCash),
    variance: shift.variance === null ? null : toNumber(shift.variance),
    status: shift.status,
    openedAt: shift.openedAt.toISOString(),
    closedAt: shift.closedAt?.toISOString() ?? null,
    notes: shift.notes,
    summary,
    movements,
    ...(includeCashDrawerMovementsAlias ? { cashDrawerMovements: movements } : {}),
  };
}

export async function listShifts(user: AuthUser, currentOnly: boolean) {
  const canSeeAllShifts = canViewAllStoreShifts(
    user.store.permissions,
    user.store.isOwner,
    user.store.roleSystemKey
  );
  const where = canSeeAllShifts
    ? { storeId: user.storeId }
    : { storeId: user.storeId, userId: user.id };

  const [currentRaw, shifts] = await Promise.all([
    prisma.shift.findFirst({
      where: { storeId: user.storeId, userId: user.id, status: 'OPEN' },
      include: shiftDetailInclude,
      orderBy: { openedAt: 'desc' },
    }),
    currentOnly
      ? Promise.resolve([])
      : prisma.shift.findMany({
          where,
          include: shiftDetailInclude,
          orderBy: { openedAt: 'desc' },
          take: 100,
        }),
  ]);

  return {
    current: currentRaw ? serializeShift(currentRaw) : null,
    shifts: currentOnly ? [] : shifts.map((s) => serializeShift(s)),
  };
}

export async function openShift(input: OpenShiftInput, user: AuthUser) {
  const existing = await prisma.shift.findFirst({
    where: { storeId: user.storeId, userId: user.id, status: 'OPEN' },
    select: { id: true },
  });
  if (existing) {
    throw new ApiError('You already have an open cashier shift', 409);
  }

  try {
    const shift = await prisma.$transaction(async (tx) => {
      const created = await tx.shift.create({
        data: {
          storeId: user.storeId,
          userId: user.id,
          openingCash: input.openingCash,
          status: 'OPEN',
          notes: input.notes?.trim() || null,
        },
      });

      await tx.cashDrawerMovement.create({
        data: {
          storeId: user.storeId,
          shiftId: created.id,
          userId: user.id,
          type: 'OPENING',
          amount: input.openingCash,
          reason: 'Cashier shift opened',
        },
      });

      return tx.shift.findUniqueOrThrow({
        where: { id: created.id },
        include: shiftDetailInclude,
      });
    });

    return serializeShift(shift);
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && (error as { code?: string }).code === 'P2002') {
      throw new ApiError('You already have an open cashier shift', 409);
    }
    throw error;
  }
}

export async function closeShift(id: string, input: CloseShiftInput, user: AuthUser) {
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
    const actualCash = input.actualCash;
    const variance = roundMoney(actualCash - summary.expectedCash);

    const closeNote = input.notes?.trim() || '';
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
      include: shiftDetailInclude,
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

  return { shift: serializeShift(closed, true) };
}

export async function recordShiftCashMovement(
  id: string,
  input: ShiftCashMovementInput,
  user: AuthUser
) {
  const { type, amount: rawAmount, reason } = input;
  const amount = roundMoney(rawAmount);

  const updatedShift = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT 1 FROM "Shift" WHERE "id" = ${id} AND "storeId" = ${user.storeId} FOR UPDATE`;

    const shift = await tx.shift.findFirst({
      where: { id, storeId: user.storeId },
      include: { cashDrawerMovements: { select: { type: true, amount: true } } },
    });
    if (!shift) {
      throw new ApiError('Shift not found', 404);
    }
    if (shift.status !== 'OPEN') {
      throw new ApiError('Cannot record cash movements on a closed shift', 409);
    }

    const canOverride = canOverrideOtherShifts(
      user.store.permissions,
      user.store.isOwner,
      user.store.roleSystemKey
    );
    if (shift.userId !== user.id && !canOverride) {
      throw new ApiError('You can only record cash movements on your own shift', 403);
    }

    const summary = summarizeShiftCash(shift.openingCash, shift.cashDrawerMovements);
    if (type === 'PAID_OUT' && amount > summary.expectedCash) {
      throw new ApiError(
        `Paid-out amount (${amount}) exceeds available drawer cash (${summary.expectedCash})`,
        400
      );
    }

    await tx.cashDrawerMovement.create({
      data: {
        storeId: user.storeId,
        shiftId: shift.id,
        userId: user.id,
        type,
        amount,
        reason: reason.trim(),
      },
    });

    return tx.shift.findUniqueOrThrow({
      where: { id: shift.id },
      include: shiftDetailInclude,
    });
  });

  return { shift: serializeShift(updatedShift) };
}
