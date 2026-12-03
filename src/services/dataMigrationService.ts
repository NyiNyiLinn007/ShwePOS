import { createHash } from 'node:crypto';
import prisma from '@/lib/prisma';
import { ApiError, type AuthUser } from '@/lib/apiAuth';
import {
  createDataMigrationWorkbook,
  importDataMigration,
  parseDataMigrationWorkbook,
  validateXlsxContainer,
  workbookBuffer,
  type MigrationRows,
  type MigrationSheetName,
} from '@/lib/dataMigration';
import {
  deriveLegacyRole,
  hasCapability,
  hasModulePermission,
  normalizeRolePermissions,
  type ModuleKey,
} from '@/lib/permissions';
import { getMyanmarDateCompact } from '@/lib/utils';
import { logAudit } from '@/services/auditService';

export const MAX_MIGRATION_FILE_SIZE = 15 * 1024 * 1024;

const SHEET_MODULE_MAP: Record<MigrationSheetName, ModuleKey> = {
  Users: 'users',
  Categories: 'categories',
  Products: 'products',
  ProductUnits: 'products',
  Customers: 'customers',
  Suppliers: 'suppliers',
  PurchaseOrders: 'purchases',
  PurchaseItems: 'purchases',
  SupplierPayments: 'suppliers',
  Shifts: 'shifts',
  Promotions: 'promotions',
  Sales: 'sales',
  SaleItems: 'sales',
  SalePayments: 'sales',
  SaleAdjustments: 'sales',
  Quotations: 'quotations',
  QuotationItems: 'quotations',
  StocktakeSessions: 'stocktake',
  StocktakeItems: 'stocktake',
  StockMovements: 'inventory',
  Expenses: 'expenses',
  CashDrawerMovements: 'shifts',
  Settings: 'settings',
  InvoiceCounters: 'settings',
};

async function allDataForStore(storeId: string): Promise<MigrationRows> {
  const [
    members,
    categories,
    products,
    productUnits,
    customers,
    suppliers,
    purchaseOrders,
    purchaseItems,
    supplierPayments,
    shifts,
    sales,
    saleItems,
    salePayments,
    saleAdjustments,
    stockMovements,
    expenses,
    cashDrawerMovements,
    promotions,
    quotations,
    quotationItems,
    stocktakeSessions,
    stocktakeItems,
    settings,
    invoiceCounters,
  ] = await Promise.all([
    prisma.storeMember.findMany({
      where: { storeId },
      select: {
        isActive: true,
        isOwner: true,
        storeRole: {
          select: {
            systemKey: true,
            permissions: true,
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            phone: true,
            isActive: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
      orderBy: { joinedAt: 'asc' },
    }),
    prisma.category.findMany({ where: { storeId }, orderBy: { name: 'asc' } }),
    prisma.product.findMany({ where: { storeId }, orderBy: { createdAt: 'asc' } }),
    prisma.productUnit.findMany({
      where: { storeId },
      orderBy: [{ productId: 'asc' }, { conversionFactor: 'asc' }],
    }),
    prisma.customer.findMany({ where: { storeId }, orderBy: { createdAt: 'asc' } }),
    prisma.supplier.findMany({ where: { storeId }, orderBy: { name: 'asc' } }),
    prisma.purchaseOrder.findMany({ where: { storeId }, orderBy: { createdAt: 'asc' } }),
    prisma.purchaseItem.findMany({ where: { purchaseOrder: { storeId } } }),
    prisma.supplierPayment.findMany({ where: { storeId }, orderBy: { createdAt: 'asc' } }),
    prisma.shift.findMany({ where: { storeId }, orderBy: { openedAt: 'asc' } }),
    prisma.sale.findMany({ where: { storeId }, orderBy: { createdAt: 'asc' } }).then((rows) =>
      rows.map(
        ({
          paymentReference: _paymentReference,
          paymentProviderResponse: _paymentProviderResponse,
          ...sale
        }) => ({
          ...sale,
          paymentReference: null,
          paymentProviderResponse: null,
        })
      )
    ),
    prisma.saleItem.findMany({ where: { sale: { storeId } } }),
    prisma.salePayment.findMany({ where: { storeId }, orderBy: { createdAt: 'asc' } }),
    prisma.saleAdjustment.findMany({ where: { storeId }, orderBy: { createdAt: 'asc' } }),
    prisma.stockMovement.findMany({ where: { storeId }, orderBy: { createdAt: 'asc' } }),
    prisma.expense.findMany({ where: { storeId }, orderBy: { date: 'asc' } }),
    prisma.cashDrawerMovement.findMany({ where: { storeId }, orderBy: { createdAt: 'asc' } }),
    prisma.promotion.findMany({ where: { storeId }, orderBy: { createdAt: 'asc' } }),
    prisma.quotation.findMany({ where: { storeId }, orderBy: { createdAt: 'asc' } }),
    prisma.quotationItem.findMany({ where: { quotation: { storeId } } }),
    prisma.stocktakeSession.findMany({ where: { storeId }, orderBy: { createdAt: 'asc' } }),
    prisma.stocktakeItem.findMany({ where: { session: { storeId } } }),
    prisma.settings.findMany({ where: { storeId } }),
    prisma.invoiceCounter.findMany({ where: { storeId }, orderBy: { date: 'asc' } }),
  ]);

  const users = members.map((m) => ({
    ...m.user,
    role: deriveLegacyRole(
      m.storeRole.systemKey,
      m.isOwner,
      normalizeRolePermissions(m.storeRole.permissions)
    ),
    isActive: m.isActive && m.user.isActive,
  }));

  return {
    Users: users,
    Categories: categories,
    Products: products,
    ProductUnits: productUnits,
    Customers: customers,
    Suppliers: suppliers,
    PurchaseOrders: purchaseOrders,
    PurchaseItems: purchaseItems,
    SupplierPayments: supplierPayments,
    Shifts: shifts,
    Sales: sales,
    SaleItems: saleItems,
    SalePayments: salePayments,
    SaleAdjustments: saleAdjustments,
    StockMovements: stockMovements,
    Expenses: expenses,
    CashDrawerMovements: cashDrawerMovements,
    Promotions: promotions,
    Quotations: quotations,
    QuotationItems: quotationItems,
    StocktakeSessions: stocktakeSessions,
    StocktakeItems: stocktakeItems,
    Settings: settings,
    InvoiceCounters: invoiceCounters,
  } as unknown as MigrationRows;
}

export async function generateMigrationExport(
  mode: 'template' | 'export',
  operator: AuthUser
): Promise<{ buffer: Buffer; filename: string }> {
  if (
    mode === 'export' &&
    !hasCapability(operator.store.permissions, 'viewCostAndProfit', operator.store.isOwner)
  ) {
    throw new ApiError(
      'Full store export includes wholesale cost prices and requires viewCostAndProfit permission.',
      403,
      'CAPABILITY_DENIED'
    );
  }

  const rawData = mode === 'export' ? await allDataForStore(operator.storeId) : {};
  const data: MigrationRows = {};
  if (mode === 'export') {
    for (const [sheetKey, sheetRows] of Object.entries(rawData) as Array<
      [MigrationSheetName, Record<string, unknown>[] | undefined]
    >) {
      if (!sheetRows) continue;
      if (sheetKey === 'Users' && !operator.store.isOwner) continue;
      const reqModule = SHEET_MODULE_MAP[sheetKey];
      if (
        operator.store.isOwner ||
        !reqModule ||
        hasModulePermission(operator.store.permissions, reqModule, 'view', operator.store.isOwner)
      ) {
        data[sheetKey] = sheetRows;
      }
    }
  }

  const workbook = createDataMigrationWorkbook(data);
  const dateStamp = getMyanmarDateCompact();
  const filename =
    mode === 'export'
      ? `shwepos-data-export-${dateStamp}.xlsx`
      : 'shwepos-data-migration-template-v2.xlsx';

  if (mode === 'export') {
    const counts = Object.fromEntries(
      Object.entries(data).map(([sheet, rows]) => [sheet, Array.isArray(rows) ? rows.length : 0])
    );
    const totalRows = Object.values(counts).reduce((sum, count) => sum + count, 0);
    await logAudit({
      storeId: operator.storeId,
      userId: operator.id,
      action: 'DATA_MIGRATION_EXPORT',
      entityType: 'DATA_MIGRATION',
      summary: `Exported ${totalRows.toLocaleString()} record(s) to ${filename}`,
      metadata: { filename, totalRows, counts },
    });
  }

  return { buffer: await workbookBuffer(workbook), filename };
}

export async function processMigrationImport(
  buffer: Buffer,
  originalName: string,
  operator: AuthUser
) {
  if (
    !hasCapability(operator.store.permissions, 'viewCostAndProfit', operator.store.isOwner)
  ) {
    throw new ApiError(
      'Store Excel import modifies wholesale cost prices and requires viewCostAndProfit permission.',
      403,
      'CAPABILITY_DENIED'
    );
  }
  if (buffer.length > MAX_MIGRATION_FILE_SIZE) {
    throw new ApiError('Excel file must be 15 MB or smaller', 400);
  }
  validateXlsxContainer(buffer);

  const rows = await parseDataMigrationWorkbook(buffer);
  if (rows.Users && rows.Users.length > 0) {
    const canImportUsers =
      operator.store.isOwner &&
      hasModulePermission(operator.store.permissions, 'users', 'edit', operator.store.isOwner);
    if (!canImportUsers) {
      throw new ApiError(
        'Only Store Owners may import or modify staff records via the Users sheet.',
        403,
        'ROLE_PERMISSION_DENIED'
      );
    }
  }

  if (!operator.store.isOwner) {
    for (const [sheetKey, sheetRows] of Object.entries(rows) as Array<
      [MigrationSheetName, Record<string, unknown>[] | undefined]
    >) {
      if (!sheetRows || sheetRows.length === 0 || sheetKey === 'Users') continue;
      const reqModule = SHEET_MODULE_MAP[sheetKey];
      if (
        reqModule &&
        !hasModulePermission(operator.store.permissions, reqModule, 'edit', false)
      ) {
        throw new ApiError(
          `Insufficient permission (${reqModule}:edit) to import the ${sheetKey} sheet.`,
          403,
          'ROLE_PERMISSION_DENIED'
        );
      }
      if (
        sheetKey === 'SaleAdjustments' &&
        !hasCapability(operator.store.permissions, 'processRefundVoid', false)
      ) {
        throw new ApiError(
          'Importing SaleAdjustments requires the processRefundVoid capability.',
          403,
          'CAPABILITY_DENIED'
        );
      }
    }
  }

  const summary = await importDataMigration(prisma, rows, operator.storeId, {
    planQuotas: operator.store.planQuotas,
    planFeatures: operator.store.planFeatures,
  });
  const total = Object.values(summary).reduce((sum, count) => sum + count, 0);
  const safeFileName = (originalName || 'upload.xlsx')
    .replace(/[^a-zA-Z0-9._ -]/g, '_')
    .slice(0, 255);

  await prisma.dataMigrationAudit.create({
    data: {
      storeId: operator.storeId,
      userId: operator.id,
      action: 'IMPORT',
      fileName: safeFileName,
      fileHash: createHash('sha256').update(buffer).digest('hex'),
      rowCount: total,
      summary,
    },
  });

  await logAudit({
    storeId: operator.storeId,
    userId: operator.id,
    action: 'DATA_MIGRATION_IMPORT',
    entityType: 'DATA_MIGRATION',
    summary: `Imported ${total.toLocaleString()} record(s) from ${safeFileName}`,
    metadata: {
      fileName: safeFileName,
      rowCount: total,
      summary,
    },
  });

  return {
    message: `Imported ${total.toLocaleString()} record(s) successfully`,
    summary,
  };
}
