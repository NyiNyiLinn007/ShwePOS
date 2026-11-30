import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { ApiError, requirePermission, handleApiError, validateCsrf } from '@/lib/apiAuth';
import {
  canManageCustomerCredit,
  canViewAllStoreSales,
  hasCapability,
} from '@/lib/permissions';
import { assertPlanFeature } from '@/lib/plans';
import { updateCustomerSchema } from '@/lib/validations';
import { serializePrismaData, toNumber } from '@/lib/number';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission('customers', 'view');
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

    const { id } = await params;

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
      return NextResponse.json(
        { error: 'Customer not found' },
        { status: 404 }
      );
    }

    const serialized = serializePrismaData(customer);
    if (user.store.roleSystemKey === 'CASHIER' && !canViewAllSales) {
      const redacted = {
        ...serialized,
        email: null,
        address: null,
      };
      return NextResponse.json(redacted, { headers: { 'Cache-Control': 'no-store' } });
    }

    return NextResponse.json(serialized, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to fetch customer');
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('customers', 'edit');

    const { id } = await params;
    const parsed = updateCustomerSchema.parse(await request.json());
    const name = parsed.name !== undefined ? parsed.name.trim() : undefined;
    const phone = parsed.phone !== undefined ? parsed.phone?.trim() || null : undefined;
    const email = parsed.email !== undefined ? parsed.email?.trim() || null : undefined;
    const address = parsed.address !== undefined ? parsed.address?.trim() || null : undefined;

    const existing = await prisma.customer.findFirst({
      where: { id, storeId: user.storeId },
    });
    if (!existing) {
      return NextResponse.json(
        { error: 'Customer not found' },
        { status: 404 }
      );
    }

    if (phone && phone !== existing.phone) {
      const phoneExists = await prisma.customer.findUnique({
        where: { storeId_phone: { storeId: user.storeId, phone } },
      });
      if (phoneExists) {
        return NextResponse.json(
          { error: 'A customer with this phone number already exists' },
          { status: 409 }
        );
      }
    }

    const canEditCreditLimit = canManageCustomerCredit(
      user.store.permissions,
      user.store.isOwner,
      user.store.roleSystemKey
    );
    const nextCreditLimit =
      parsed.creditLimit !== undefined
        ? parsed.creditLimit !== null && parsed.creditLimit > 0
          ? parsed.creditLimit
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

    return NextResponse.json(serializePrismaData(customer));
  } catch (error) {
    return handleApiError(error, 'Failed to update customer');
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(_request);
    const user = await requirePermission('customers', 'delete');

    const { id } = await params;

    const existing = await prisma.customer.findFirst({
      where: { id, storeId: user.storeId },
      include: {
        sales: { select: { id: true }, take: 1 },
        salePayments: { select: { id: true }, take: 1 },
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: 'Customer not found' },
        { status: 404 }
      );
    }

    if (
      existing.sales.length > 0 ||
      Number(existing.creditBalance) > 0 ||
      existing.salePayments.length > 0
    ) {
      return NextResponse.json(
        {
          error:
            'Cannot delete customer with existing sales, repayments, or outstanding credit balance.',
        },
        { status: 400 }
      );
    }

    await prisma.customer.delete({ where: { id: existing.id } });

    return NextResponse.json({ message: 'Customer deleted successfully' });
  } catch (error) {
    return handleApiError(error, 'Failed to delete customer');
  }
}
