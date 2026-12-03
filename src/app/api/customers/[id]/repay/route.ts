import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { ApiError, handleApiError, requirePermission, validateCsrf } from '@/lib/apiAuth';
import { canManageCustomerCredit } from '@/lib/permissions';
import { repayCustomerDebtSchema } from '@/lib/validations';
import { roundMoney, serializePrismaData, toNumber } from '@/lib/number';
import { logAudit } from '@/services/auditService';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('customers', 'edit');
    const { id } = await params;

    const parsed = repayCustomerDebtSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { amount: rawAmount, method, reference, notes } = parsed.data;
    const amount = roundMoney(rawAmount);
    const cleanRef = reference?.trim() || null;

    if (method !== 'CASH' && !cleanRef) {
      return NextResponse.json(
        { error: 'Payment reference is required for non-cash repayments' },
        { status: 400 }
      );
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
      if (method === 'CASH') {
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
                reason: `Credit repayment from ${customer.name}${notes ? `: ${notes}` : ''}`,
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

      const trimmedNotes = notes?.trim() || null;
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
            method,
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

      // Any residual repayment beyond tracked unpaid sales (e.g. legacy imported customer balance)
      if (remainingToAllocate > 0 || createdPayments.length === 0) {
        const unlinkedAmount = createdPayments.length === 0 ? amount : remainingToAllocate;
        const unlinkedPayment = await tx.salePayment.create({
          data: {
            storeId: user.storeId,
            customerId: customer.id,
            userId: user.id,
            shiftId: activeShiftId,
            method,
            amount: unlinkedAmount,
            reference: cleanRef,
            type: 'DEBT_REPAYMENT',
            notes: trimmedNotes,
          },
        });
        createdPayments.push(unlinkedPayment);
      }

      // Preserve top-level `payment` summary with full repayment amount for receipt modal compatibility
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
          summary: `Received ${amount} K (${method}) debt repayment from ${customer.name} (Remaining: ${newCreditBalance} K)`,
          metadata: {
            customerName: customer.name,
            previousBalance: currentDebt,
            paidAmount: amount,
            newCreditBalance,
            method,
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

    return NextResponse.json(serializePrismaData(result), { status: 201 });
  } catch (error) {
    return handleApiError(error, 'Failed to record debt repayment');
  }
}
