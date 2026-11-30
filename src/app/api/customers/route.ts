import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { ApiError, requireAuth, handleApiError, validateCsrf } from '@/lib/apiAuth';
import { canManageCustomerCredit, hasModulePermission } from '@/lib/permissions';
import { assertPlanFeature } from '@/lib/plans';
import { createCustomerSchema } from '@/lib/validations';

const MAX_SEARCH_LENGTH = 100;

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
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
      throw new ApiError('Your role does not have permission to view customers', 403, 'ROLE_PERMISSION_DENIED');
    }

    const searchParams = request.nextUrl.searchParams;
    const search = (searchParams.get('search') || '').trim().slice(0, MAX_SEARCH_LENGTH);
    const page = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(20, Math.max(1, Number.parseInt(searchParams.get('limit') || '10', 10) || 10));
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

    // POS-only users or Cashiers receive minimal checkout-safe fields (no email/address/history)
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
      return NextResponse.json(
        customers.map((c) => ({
          ...c,
          creditBalance: Number(c.creditBalance),
          creditLimit: c.creditLimit !== null ? Number(c.creditLimit) : null,
        })),
        { headers: { 'Cache-Control': 'no-store' } }
      );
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

    const result = customers.map((customer) => {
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

    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to fetch customers');
  }
}

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requireAuth();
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
      throw new ApiError('Your role does not have permission to create customers', 403, 'ROLE_PERMISSION_DENIED');
    }

    const parsed = createCustomerSchema.parse(await request.json());
    const name = parsed.name.trim();
    const phone = parsed.phone?.trim() || null;

    if (phone) {
      const existingPhone = await prisma.customer.findUnique({
        where: { storeId_phone: { storeId: user.storeId, phone } },
      });
      if (existingPhone) {
        return NextResponse.json(
          { error: 'A customer with this phone number already exists' },
          { status: 409 }
        );
      }
    }

    const canSetCreditLimit = canManageCustomerCredit(
      user.store.permissions,
      user.store.isOwner,
      user.store.roleSystemKey
    );
    const wantsPositiveCreditLimit =
      parsed.creditLimit !== undefined && parsed.creditLimit !== null && parsed.creditLimit > 0;
    if (wantsPositiveCreditLimit && canSetCreditLimit) {
      assertPlanFeature(user.store.planFeatures, 'creditLedger');
    }

    const customer = await prisma.customer.create({
      data: {
        storeId: user.storeId,
        name,
        phone,
        email: parsed.email?.trim() || null,
        address: parsed.address?.trim() || null,
        creditLimit:
          canSetCreditLimit && wantsPositiveCreditLimit
            ? parsed.creditLimit
            : null,
      },
    });

    return NextResponse.json(
      {
        ...customer,
        totalPurchases: Number(customer.totalPurchases),
        creditBalance: Number(customer.creditBalance),
        creditLimit: customer.creditLimit !== null ? Number(customer.creditLimit) : null,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, 'Failed to create customer');
  }
}
