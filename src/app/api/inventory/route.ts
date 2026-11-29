import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { ApiError, requirePermission, handleApiError, validateCsrf } from '@/lib/apiAuth';
import { inventoryMovementSchema } from '@/lib/validations';
import { serializePrismaData, toNumber } from '@/lib/number';
import { isFractionalUnit, parseMyanmarDateBoundary, roundQuantity } from '@/lib/utils';
import { logAudit } from '@/services/auditService';

export async function GET(request: NextRequest) {
  try {
    const user = await requirePermission('inventory', 'view');

    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    const productId = searchParams.get('productId');
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(500, Math.max(1, parseInt(searchParams.get('limit') || '50', 10) || 50));

    const where: Record<string, unknown> = {
      storeId: user.storeId,
    };

    if (type) {
      where.type = type;
    }

    if (productId) {
      where.productId = productId;
    }

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) {
        const start = parseMyanmarDateBoundary(startDate, false);
        if (!start) {
          return NextResponse.json(
            { error: 'Invalid startDate parameter (expected YYYY-MM-DD)' },
            { status: 400 }
          );
        }
        (where.createdAt as Record<string, unknown>).gte = start;
      }
      if (endDate) {
        const end = parseMyanmarDateBoundary(endDate, true);
        if (!end) {
          return NextResponse.json(
            { error: 'Invalid endDate parameter (expected YYYY-MM-DD)' },
            { status: 400 }
          );
        }
        (where.createdAt as Record<string, unknown>).lte = end;
      }
    }

    const [movements, total] = await Promise.all([
      prisma.stockMovement.findMany({
        where,
        include: {
          product: {
            select: { id: true, name: true, nameMm: true, sku: true, unit: true },
          },
          user: {
            select: { id: true, name: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.stockMovement.count({ where }),
    ]);

    return NextResponse.json({
      movements: serializePrismaData(movements),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return handleApiError(error, 'Failed to fetch stock movements');
  }
}

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('inventory', 'edit');

    const body = await request.json();
    const parsed = inventoryMovementSchema.parse(body);
    const { productId, quantity: rawQuantity, type, reason } = parsed;
    const quantity = roundQuantity(rawQuantity);

    if ((type === 'IN' || type === 'OUT' || type === 'RETURN') && quantity <= 0) {
      return NextResponse.json({ error: 'Quantity must be greater than zero' }, { status: 400 });
    }

    const movement = await prisma.$transaction(async (tx) => {
      if (type === 'ADJUSTMENT') {
        await tx.$executeRaw`SELECT 1 FROM "Product" WHERE "id" = ${productId} AND "storeId" = ${user.storeId} FOR UPDATE`;
      }

      const product = await tx.product.findFirst({
        where: { id: productId, storeId: user.storeId },
      });

      if (!product) {
        throw new ApiError('Product not found', 404);
      }

      if (!isFractionalUnit(product.unit) && !Number.isInteger(quantity)) {
        throw new ApiError(
          `Fractional quantity (${quantity}) is not allowed for unit '${product.unit}' on ${product.name}`,
          400
        );
      }

      let previousStock = roundQuantity(toNumber(product.stockQuantity));
      let newStock: number;

      switch (type) {
        case 'IN':
        case 'RETURN': {
          const updated = await tx.product.update({
            where: { id: product.id },
            data: { stockQuantity: { increment: quantity } },
            select: { stockQuantity: true },
          });
          newStock = roundQuantity(toNumber(updated.stockQuantity));
          previousStock = roundQuantity(newStock - quantity);
          break;
        }
        case 'OUT': {
          const outResult = await tx.product.updateMany({
            where: { id: product.id, storeId: user.storeId, stockQuantity: { gte: quantity } },
            data: { stockQuantity: { decrement: quantity } },
          });
          if (outResult.count === 0) {
            throw new ApiError(
              `Insufficient stock. Current: ${previousStock}, Requested: ${quantity}`,
              409
            );
          }
          const updated = await tx.product.findUniqueOrThrow({
            where: { id: product.id },
            select: { stockQuantity: true },
          });
          newStock = roundQuantity(toNumber(updated.stockQuantity));
          previousStock = roundQuantity(newStock + quantity);
          break;
        }
        case 'ADJUSTMENT': {
          newStock = roundQuantity(quantity);
          await tx.product.update({
            where: { id: product.id },
            data: { stockQuantity: newStock },
          });
          break;
        }
        default:
          throw new ApiError('Invalid movement type', 400);
      }

      const created = await tx.stockMovement.create({
        data: {
          storeId: user.storeId,
          productId: product.id,
          userId: user.id,
          quantity,
          type,
          reason: reason || null,
          previousStock,
          newStock,
        },
        include: {
          product: {
            select: { id: true, name: true, nameMm: true, sku: true, unit: true },
          },
          user: {
            select: { id: true, name: true },
          },
        },
      });

      await logAudit(
        {
          storeId: user.storeId,
          userId: user.id,
          action: 'STOCK_ADJUSTMENT',
          entityType: 'INVENTORY',
          entityId: product.id,
          summary: `Stock ${type} for ${product.name}: ${previousStock} -> ${newStock} ${product.unit} (${reason})`,
          metadata: {
            productName: product.name,
            type,
            quantity,
            previousStock,
            newStock,
            reason,
          },
        },
        tx
      );

      return created;
    });

    return NextResponse.json(serializePrismaData(movement), { status: 201 });
  } catch (error) {
    return handleApiError(error, 'Failed to create stock movement');
  }
}
