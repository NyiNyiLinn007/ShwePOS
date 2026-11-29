import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleApiError, requirePermission } from '@/lib/apiAuth';

export async function GET() {
  try {
    const user = await requirePermission('inventory', 'view');

    const rows = await prisma.$queryRaw<Array<{ count: number }>>`
      SELECT COUNT(*)::int AS "count"
      FROM "Product"
      WHERE "storeId" = ${user.storeId}
        AND "isActive" = true
        AND "stockQuantity" <= "lowStockThreshold"
    `;
    const count = rows[0]?.count ?? 0;

    return NextResponse.json({ count });
  } catch (error) {
    return handleApiError(error, 'Failed to fetch low stock count');
  }
}
