import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import {
  getTodayRange,
  getLastNDayLabels,
  formatShortDate,
  getMyanmarDateParts,
  parseMyanmarDateBoundary,
  roundQuantity,
} from '@/lib/utils';
import { canViewAllStoreSales, hasModulePermission } from '@/lib/permissions';
import type { VerifiedPageSession } from '@/lib/pageAuth';
import DashboardClient from '@/components/dashboard/DashboardClient';
import { toNumber } from '@/lib/number';

const ACTIVE_SALE_STATUSES = ['COMPLETED', 'PARTIALLY_REFUNDED'];

function getMyanmarDaysAgoStart(daysAgo: number): Date {
  const { year, month, day } = getMyanmarDateParts();
  const target = new Date(Date.UTC(year, month, day - daysAgo));
  const key = `${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, '0')}-${String(target.getUTCDate()).padStart(2, '0')}`;
  return parseMyanmarDateBoundary(key, false) ?? new Date(Date.now() - daysAgo * 86400_000);
}

function getMyanmarDaysAheadEnd(daysAhead: number): Date {
  const { year, month, day } = getMyanmarDateParts();
  const target = new Date(Date.UTC(year, month, day + daysAhead));
  const key = `${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, '0')}-${String(target.getUTCDate()).padStart(2, '0')}`;
  return parseMyanmarDateBoundary(key, true) ?? new Date(Date.now() + daysAhead * 86400_000);
}

export async function DashboardServerView({ session }: { session: VerifiedPageSession }) {
  const storeId = session.user.storeId;
  const perms = session.user.store.permissions;
  const isOwner = session.user.store.isOwner;
  const canViewSalesHistory = hasModulePermission(perms, 'sales', 'view', isOwner);
  const canViewReports = hasModulePermission(perms, 'reports', 'view', isOwner);
  const canViewSales = canViewSalesHistory || canViewReports;
  const canViewAllSales = canViewAllStoreSales(perms, isOwner, session.user.store.roleSystemKey);
  const canViewInventory = hasModulePermission(perms, 'inventory', 'view', isOwner);
  const saleScope = canViewAllSales ? { storeId } : { storeId, userId: session.user.id };
  const { start: todayStart, end: todayEnd } = getTodayRange();
  const thirtyDaysFromNow = getMyanmarDaysAheadEnd(30);
  const thirtyDaysAgo = getMyanmarDaysAgoStart(30);
  const sevenDaysAgo = getMyanmarDaysAgoStart(6);

  const [
    todaySales,
    totalProducts,
    lowStockRows,
    alertProductsRaw,
    topProductsRaw,
    last7DaysSales,
  ] = await Promise.all([
    canViewSales
      ? prisma.sale.findMany({
          where: {
            ...saleScope,
            createdAt: { gte: todayStart, lte: todayEnd },
            status: { in: ACTIVE_SALE_STATUSES },
          },
          select: {
            id: true,
            invoiceNumber: true,
            totalAmount: true,
            paymentMethod: true,
            createdAt: true,
            customer: { select: { name: true } },
            _count: { select: { items: true } },
          },
          orderBy: { createdAt: 'desc' },
        })
      : Promise.resolve([]),
    prisma.product.count({
      where: { storeId, isActive: true },
    }),
    prisma.$queryRaw<Array<{ count: number }>>`
      SELECT COUNT(*)::int AS "count"
      FROM "Product"
      WHERE "storeId" = ${storeId}
        AND "isActive" = true
        AND "stockQuantity" <= "lowStockThreshold"
    `,
    prisma.$queryRaw<
      Array<{
        id: string;
        name: string;
        nameMm: string | null;
        sku: string;
        stockQuantity: number;
        lowStockThreshold: number;
        unit: string;
        expiryDate: Date | null;
        batchNumber: string | null;
      }>
    >`
      SELECT "id", "name", "nameMm", "sku",
             "stockQuantity"::float8 AS "stockQuantity",
             "lowStockThreshold"::float8 AS "lowStockThreshold",
             "unit", "expiryDate", "batchNumber"
      FROM "Product"
      WHERE "storeId" = ${storeId}
        AND "isActive" = true
        AND ("stockQuantity" <= "lowStockThreshold" OR ("expiryDate" IS NOT NULL AND "expiryDate" <= ${thirtyDaysFromNow}))
      ORDER BY "stockQuantity" ASC, "expiryDate" ASC NULLS LAST
      LIMIT 8
    `,
    canViewSales
      ? prisma.$queryRaw<
          Array<{
            productId: string;
            productName: string;
            totalQuantity: number;
            totalRevenue: number;
          }>
        >`
          WITH line_net AS (
            SELECT
              si."saleId",
              si."productId",
              GREATEST(0, si."quantity" - si."refundedQuantity") * COALESCE(NULLIF(si."unitFactor", 0), 1) AS net_qty,
              CASE
                WHEN si."quantity" > 0 THEN si."total" * (GREATEST(0, si."quantity" - si."refundedQuantity") / si."quantity")
                ELSE 0
              END AS item_net_total
            FROM "SaleItem" si
            INNER JOIN "Sale" s ON s."id" = si."saleId"
            WHERE s."storeId" = ${storeId}
              AND s."status" IN ('COMPLETED', 'PARTIALLY_REFUNDED')
              AND s."createdAt" >= ${thirtyDaysAgo}
              AND GREATEST(0, si."quantity" - si."refundedQuantity") > 0
              ${!canViewAllSales ? Prisma.sql`AND s."userId" = ${session.user.id}` : Prisma.empty}
          ),
          sale_totals AS (
            SELECT
              ln."saleId",
              SUM(ln.item_net_total) AS sum_item_net,
              CASE
                WHEN s."taxAmount" > 0 AND s."totalAmount" > 0 THEN
                  GREATEST(
                    0,
                    s."totalAmount" - (
                      s."taxAmount" * (
                        s."totalAmount" / GREATEST(s."totalAmount", s."subtotal" - s."discountAmount" + s."taxAmount")
                      )
                    )
                  )
                ELSE GREATEST(0, s."totalAmount")
              END AS sale_net_ex_tax
            FROM line_net ln
            INNER JOIN "Sale" s ON s."id" = ln."saleId"
            GROUP BY ln."saleId", s."totalAmount", s."taxAmount", s."subtotal", s."discountAmount"
          )
          SELECT
            ln."productId",
            COALESCE(p."name", 'Unknown Product') AS "productName",
            ROUND(SUM(ln.net_qty)::numeric, 3)::float8 AS "totalQuantity",
            ROUND(SUM(
              CASE
                WHEN st.sum_item_net > 0 THEN ln.item_net_total * (st.sale_net_ex_tax / st.sum_item_net)
                ELSE 0
              END
            )::numeric, 0)::float8 AS "totalRevenue"
          FROM line_net ln
          INNER JOIN sale_totals st ON st."saleId" = ln."saleId"
          LEFT JOIN "Product" p ON p."id" = ln."productId"
          GROUP BY ln."productId", p."name"
          ORDER BY "totalRevenue" DESC
          LIMIT 5
        `
      : Promise.resolve([]),
    canViewSales
      ? prisma.sale.findMany({
          where: {
            ...saleScope,
            createdAt: { gte: sevenDaysAgo },
            status: { in: ACTIVE_SALE_STATUSES },
          },
          select: {
            totalAmount: true,
            createdAt: true,
          },
        })
      : Promise.resolve([]),
  ]);

  const todayRevenue = todaySales.reduce((sum, sale) => sum + toNumber(sale.totalAmount), 0);
  const totalSalesToday = todaySales.length;
  const actualLowStockCount = lowStockRows[0]?.count ?? 0;

  const alertProducts = alertProductsRaw.map((p) => ({
    id: p.id,
    name: p.name,
    nameMm: p.nameMm,
    sku: p.sku,
    stockQuantity: Number(p.stockQuantity),
    lowStockThreshold: Number(p.lowStockThreshold),
    unit: p.unit,
    expiryDate: p.expiryDate ? p.expiryDate.toISOString() : null,
    batchNumber: p.batchNumber,
  }));

  const recentSales = todaySales.slice(0, 10).map((sale) => ({
    id: sale.id,
    invoiceNumber: sale.invoiceNumber,
    customerName: sale.customer?.name ?? null,
    itemCount: sale._count.items,
    totalAmount: toNumber(sale.totalAmount),
    paymentMethod: sale.paymentMethod,
    createdAt: sale.createdAt.toISOString(),
  }));

  const topProducts = topProductsRaw.map((tp) => ({
    productId: tp.productId,
    productName: tp.productName,
    totalQuantity: roundQuantity(Number(tp.totalQuantity) || 0),
    totalRevenue: Math.round(Number(tp.totalRevenue) || 0),
  }));

  const dayLabels = getLastNDayLabels(7);
  const salesByDay = new Map<string, number>();
  dayLabels.forEach((label) => salesByDay.set(label, 0));

  last7DaysSales.forEach((sale) => {
    const label = formatShortDate(sale.createdAt);
    const current = salesByDay.get(label) ?? 0;
    salesByDay.set(label, current + toNumber(sale.totalAmount));
  });

  const salesChartData = dayLabels.map((label) => ({
    date: label,
    amount: Math.round(salesByDay.get(label) ?? 0),
  }));

  return (
    <DashboardClient
      role={session.user.role}
      roleName={session.user.store.roleName}
      canViewSales={canViewSales}
      canViewSalesHistory={canViewSalesHistory}
      canViewInventory={canViewInventory}
      todayRevenue={todayRevenue}
      totalSales={totalSalesToday}
      totalProducts={totalProducts}
      lowStockCount={actualLowStockCount}
      recentSales={recentSales}
      topProducts={topProducts}
      salesChartData={salesChartData}
      alertProducts={alertProducts}
    />
  );
}
