import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import prisma from '@/lib/prisma';
import {
  createDataMigrationWorkbook,
  DataMigrationError,
  importDataMigration,
  parseDataMigrationWorkbook,
  validateXlsxContainer,
  workbookBuffer,
  type MigrationRows,
  type MigrationSheetName,
} from '@/lib/dataMigration';
import {
  ApiError,
  handleApiError,
  requireCapability,
  requirePermission,
  validateCsrf,
} from '@/lib/apiAuth';
import {
  deriveLegacyRole,
  hasCapability,
  hasModulePermission,
  normalizeRolePermissions,
  type ModuleKey,
} from '@/lib/permissions';
import { assertPlanFeature } from '@/lib/plans';
import { consumeRateLimit } from '@/lib/rateLimit';
import { getMyanmarDateCompact } from '@/lib/utils';
import { logAudit } from '@/services/auditService';

export const runtime = 'nodejs';
export const maxDuration = 60;

const MAX_FILE_SIZE = 15 * 1024 * 1024;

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

function excelResponse(buffer: Buffer, filename: string): NextResponse {
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}

export async function GET(request: NextRequest) {
  try {
    await requirePermission('settings', 'view');
    const operator = await requireCapability('exportData');
    assertPlanFeature(operator.store.planFeatures, 'dataMigration');
    const downloadLimit = await consumeRateLimit(`data-migration:download:${operator.id}`, {
      limit: 20,
      windowMs: 60 * 60 * 1000,
    });
    if (!downloadLimit.allowed) {
      return NextResponse.json(
        { error: 'Too many migration downloads. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(downloadLimit.retryAfterSeconds) } }
      );
    }
    const mode = request.nextUrl.searchParams.get('mode') || 'template';
    if (mode !== 'template' && mode !== 'export') {
      return NextResponse.json({ error: 'Invalid download mode' }, { status: 400 });
    }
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
        : `shwepos-data-migration-template-v2.xlsx`;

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

    return excelResponse(await workbookBuffer(workbook), filename);
  } catch (error) {
    return handleApiError(error, 'Failed to create Excel workbook');
  }
}

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    await requirePermission('settings', 'edit');
    const operator = await requireCapability('exportData');
    if (
      !hasCapability(
        operator.store.permissions,
        'viewCostAndProfit',
        operator.store.isOwner
      )
    ) {
      throw new ApiError(
        'Store Excel import modifies wholesale cost prices and requires viewCostAndProfit permission.',
        403,
        'CAPABILITY_DENIED'
      );
    }
    assertPlanFeature(operator.store.planFeatures, 'dataMigration');
    const importLimit = await consumeRateLimit(`data-migration:import:${operator.id}`, {
      limit: 3,
      windowMs: 60 * 60 * 1000,
    });
    if (!importLimit.allowed) {
      return NextResponse.json(
        { error: 'Too many migration imports. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(importLimit.retryAfterSeconds) } }
      );
    }

    const formData = await request.formData();
    const file = formData.get('file');
    if (!file || typeof file !== 'object' || !('arrayBuffer' in file)) {
      return NextResponse.json(
        { error: 'Please choose an Excel file to import' },
        { status: 400 }
      );
    }

    const upload = file as {
      arrayBuffer: () => Promise<ArrayBuffer>;
      size?: number;
      name?: string;
    };
    if ((upload.size ?? 0) > MAX_FILE_SIZE) {
      return NextResponse.json({ error: 'Excel file must be 15 MB or smaller' }, { status: 400 });
    }

    const filename = (upload.name || '').toLowerCase();
    if (!filename.endsWith('.xlsx')) {
      return NextResponse.json({ error: 'Only .xlsx files are supported' }, { status: 400 });
    }

    const buffer = Buffer.from(await upload.arrayBuffer());
    if (buffer.length > MAX_FILE_SIZE) {
      return NextResponse.json({ error: 'Excel file must be 15 MB or smaller' }, { status: 400 });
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
    const safeFileName = (upload.name || 'upload.xlsx')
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

    return NextResponse.json(
      {
        message: `Imported ${total.toLocaleString()} record(s) successfully`,
        summary,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    if (error instanceof DataMigrationError) {
      return NextResponse.json(
        { error: error.message, details: error.details },
        { status: error.status }
      );
    }
    return handleApiError(error, 'Failed to import Excel data');
  }
}
