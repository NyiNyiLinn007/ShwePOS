import { inflateRawSync } from 'node:zlib';
import readXlsxFile, { type Sheet } from 'read-excel-file/node';
import bcrypt from 'bcryptjs';
import type { Prisma, PrismaClient } from '@prisma/client';
import {
  ADJUSTMENT_TYPES,
  CASH_MOVEMENT_TYPES,
  DATA_MIGRATION_SHEETS,
  DataMigrationError,
  INSTRUCTIONS_SHEET,
  MOVEMENT_TYPES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  PRODUCT_UNITS,
  PROMOTION_TYPES,
  PURCHASE_PAYMENT_METHODS,
  PURCHASE_STATUSES,
  QUOTATION_STATUSES,
  REVERSAL_STATUSES,
  SALE_PAYMENT_METHODS,
  SALE_PAYMENT_TYPES,
  SALE_STATUSES,
  SHIFT_STATUSES,
  STOCKTAKE_STATUSES,
  SUPPLIER_PAYMENT_METHODS,
  USER_ROLES,
  type MigrationRows,
  type MigrationSheetName,
} from '@/lib/dataMigrationSchema';
import {
  MEDIA_OMITTED_MARKER,
  createDataMigrationWorkbook,
  workbookBuffer,
  type MigrationWorkbook,
} from '@/lib/dataMigrationWorkbook';
import { calculateLineAmounts } from '@/lib/saleCalculator';
import { getMyanmarCurrentMonthRange } from '@/lib/planHelpers';
import { isFractionalUnit } from '@/lib/utils';
import { isSafeImageUrl } from '@/lib/validations';

export {
  DATA_MIGRATION_SHEETS,
  DataMigrationError,
  createDataMigrationWorkbook,
  workbookBuffer,
  type MigrationRows,
  type MigrationSheetName,
  type MigrationWorkbook,
};

const MAX_IMPORT_ROWS = 100_000;
const MAX_IMPORT_COLUMNS = 64;
const MAX_MIGRATION_MONEY = 1_000_000_000_000;
const MAX_MIGRATION_INTEGER = 1_000_000_000;
const MAX_XLSX_ENTRIES = 2_000;
const MAX_XLSX_UNCOMPRESSED_SIZE = 128 * 1024 * 1024;

/** Reject ZIP bombs, Central-vs-Local header desyncs, and malformed containers before invoking the XLSX parser (H-1). */
export function validateXlsxContainer(buffer: Buffer): void {
  if (buffer.length < 22 || buffer.subarray(0, 4).toString('hex') !== '504b0304') {
    throw new DataMigrationError('The uploaded file is not a valid .xlsx workbook');
  }

  const endRecordSignature = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
  const endRecordOffset = buffer.lastIndexOf(endRecordSignature);
  if (endRecordOffset < 0 || endRecordOffset + 22 > buffer.length) {
    throw new DataMigrationError('The uploaded file has an invalid ZIP directory');
  }

  const centralDirectorySize = buffer.readUInt32LE(endRecordOffset + 12);
  const centralDirectoryOffset = buffer.readUInt32LE(endRecordOffset + 16);
  if (centralDirectorySize === 0xffffffff || centralDirectoryOffset === 0xffffffff) {
    throw new DataMigrationError('ZIP64 workbooks are not supported');
  }
  const centralDirectoryEnd = centralDirectoryOffset + centralDirectorySize;
  if (centralDirectoryEnd > buffer.length) {
    throw new DataMigrationError('The uploaded file has an invalid ZIP directory');
  }

  let entries = 0;
  let declaredUncompressedSize = 0;
  let actualUncompressedSize = 0;
  const coveredLocalOffsets = new Set<number>();
  let cursor = centralDirectoryOffset;

  while (cursor < centralDirectoryEnd) {
    if (cursor + 46 > centralDirectoryEnd || buffer.readUInt32LE(cursor) !== 0x02014b50) {
      throw new DataMigrationError('The uploaded file has an invalid ZIP entry');
    }
    const generalFlags = buffer.readUInt16LE(cursor + 8);
    const compressionMethod = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const entrySize = buffer.readUInt32LE(cursor + 24);
    const fileNameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = buffer.readUInt32LE(cursor + 42);
    const entryEnd = cursor + 46 + fileNameLength + extraLength + commentLength;
    if (entryEnd > centralDirectoryEnd) {
      throw new DataMigrationError('The uploaded file has an invalid ZIP entry');
    }
    if ((generalFlags & 0x01) !== 0) {
      throw new DataMigrationError('Encrypted workbooks are not supported');
    }
    if (compressionMethod !== 0 && compressionMethod !== 8) {
      throw new DataMigrationError('Unsupported ZIP compression method in workbook');
    }
    const fileName = buffer.subarray(cursor + 46, cursor + 46 + fileNameLength).toString('utf8');
    if (fileName.startsWith('/') || fileName.split('/').includes('..')) {
      throw new DataMigrationError('The uploaded file contains an unsafe ZIP path');
    }
    if (compressedSize > buffer.length || entrySize > MAX_XLSX_UNCOMPRESSED_SIZE) {
      throw new DataMigrationError('The uploaded workbook contains an oversized ZIP entry');
    }

    // Cross-validate Central Directory entry against its Local File Header (0x04034b50)
    if (
      localHeaderOffset + 30 > centralDirectoryOffset ||
      buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50
    ) {
      throw new DataMigrationError('The uploaded file has a mismatched ZIP local header');
    }
    const localFlags = buffer.readUInt16LE(localHeaderOffset + 6);
    const localMethod = buffer.readUInt16LE(localHeaderOffset + 8);
    const localCompSize = buffer.readUInt32LE(localHeaderOffset + 18);
    const localUncompSize = buffer.readUInt32LE(localHeaderOffset + 22);
    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;

    if (
      (localFlags & 0x01) !== 0 ||
      localMethod !== compressionMethod ||
      localUncompSize > MAX_XLSX_UNCOMPRESSED_SIZE ||
      localCompSize > buffer.length ||
      dataStart > centralDirectoryOffset ||
      dataEnd > centralDirectoryOffset
    ) {
      throw new DataMigrationError('The uploaded workbook contains an invalid or oversized ZIP local entry');
    }
    const hasDataDescriptor = (localFlags & 0x08) !== 0;
    if (hasDataDescriptor) {
      if (
        (localCompSize !== 0 && localCompSize !== compressedSize) ||
        (localUncompSize !== 0 && localUncompSize !== entrySize)
      ) {
        throw new DataMigrationError('The uploaded workbook has inconsistent ZIP descriptor sizes');
      }
    } else if (localCompSize !== compressedSize || localUncompSize !== entrySize) {
      throw new DataMigrationError('The uploaded workbook has mismatched ZIP header sizes');
    }

    const localName = buffer
      .subarray(localHeaderOffset + 30, localHeaderOffset + 30 + localNameLen)
      .toString('utf8');
    if (localName !== fileName) {
      throw new DataMigrationError('The uploaded workbook has mismatched ZIP entry names');
    }

    // Bound actual decompressed size to neutralize streaming DEFLATE bombs
    if (compressionMethod === 8 && compressedSize > 0) {
      try {
        const remainingBudget = Math.max(1, MAX_XLSX_UNCOMPRESSED_SIZE - actualUncompressedSize + 1);
        const inflated = inflateRawSync(buffer.subarray(dataStart, dataEnd), {
          maxOutputLength: Math.min(MAX_XLSX_UNCOMPRESSED_SIZE, remainingBudget),
        });
        actualUncompressedSize += inflated.length;
      } catch {
        throw new DataMigrationError('The uploaded workbook exceeds safe decompression limits or is corrupted');
      }
    } else {
      actualUncompressedSize += compressedSize;
    }

    coveredLocalOffsets.add(localHeaderOffset);
    entries += 1;
    declaredUncompressedSize += entrySize;
    if (
      entries > MAX_XLSX_ENTRIES ||
      declaredUncompressedSize > MAX_XLSX_UNCOMPRESSED_SIZE ||
      actualUncompressedSize > MAX_XLSX_UNCOMPRESSED_SIZE
    ) {
      throw new DataMigrationError('The uploaded workbook is too large after decompression');
    }
    cursor = entryEnd;
  }

  if (entries === 0 || cursor !== centralDirectoryEnd || !coveredLocalOffsets.has(0)) {
    throw new DataMigrationError('The uploaded workbook contains invalid or unreferenced ZIP entries');
  }
}

/* ---------- Cell Parsing & Validation Helpers ---------- */

function isBlank(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
}

function stringValue(value: unknown): string | null {
  if (isBlank(value)) return null;
  const raw = String(value);
  // Remove only the leading apostrophe protection marker added on export (including whitespace/tab/CR).
  const unescaped = /^'(?:[\s]*[=+\-@]|[\t\r])/.test(raw) ? raw.slice(1) : raw;
  const trimmed = unescaped.trim();
  return trimmed ? trimmed : null;
}

function assertSafeMediaUrl(
  url: string | null,
  field: string,
  sheet: string,
  rowNumber: number
): string | null {
  if (!url || url === MEDIA_OMITTED_MARKER) return url;
  if (!isSafeImageUrl(url)) {
    migrationError(
      field,
      'must be an http(s) URL, relative path, or safe PNG/JPEG/WebP/GIF data URL',
      sheet,
      rowNumber
    );
  }
  return url;
}

function requiredString(
  row: Record<string, unknown>,
  field: string,
  sheet: string,
  rowNumber: number
): string {
  const value = stringValue(row[field]);
  if (!value) {
    throw new DataMigrationError(`Missing required value: ${field}`, [
      { sheet, row: rowNumber, message: `${field} is required` },
    ]);
  }
  return value;
}

function migrationError(field: string, message: string, sheet: string, rowNumber: number): never {
  throw new DataMigrationError(`Invalid ${field}`, [{ sheet, row: rowNumber, message }]);
}

function numberValue(
  row: Record<string, unknown>,
  field: string,
  sheet: string,
  rowNumber: number,
  required = false
): number | null {
  const raw = row[field];
  if (isBlank(raw)) {
    if (required) requiredString(row, field, sheet, rowNumber);
    return null;
  }
  const value = typeof raw === 'number' ? raw : Number(String(raw).replace(/,/g, '').trim());
  if (!Number.isFinite(value)) {
    throw new DataMigrationError(`Invalid number in ${field}`, [
      { sheet, row: rowNumber, message: `${field} must be a valid number` },
    ]);
  }
  if (Math.abs(value) > MAX_MIGRATION_MONEY) {
    throw new DataMigrationError(`Number in ${field} is too large`, [
      { sheet, row: rowNumber, message: `${field} is outside the supported range` },
    ]);
  }
  return value;
}

function integerValue(
  row: Record<string, unknown>,
  field: string,
  sheet: string,
  rowNumber: number,
  required = false
): number | null {
  const value = numberValue(row, field, sheet, rowNumber, required);
  if (value === null) return null;
  if (!Number.isInteger(value)) {
    throw new DataMigrationError(`Invalid integer in ${field}`, [
      { sheet, row: rowNumber, message: `${field} must be a whole number` },
    ]);
  }
  if (Math.abs(value) > MAX_MIGRATION_INTEGER) {
    throw new DataMigrationError(`Integer in ${field} is too large`, [
      { sheet, row: rowNumber, message: `${field} is outside the supported range` },
    ]);
  }
  return value;
}

function nonNegativeNumberValue(
  row: Record<string, unknown>,
  field: string,
  sheet: string,
  rowNumber: number,
  required = false
): number | null {
  const value = numberValue(row, field, sheet, rowNumber, required);
  if (value !== null && value < 0) {
    migrationError(field, `${field} cannot be negative`, sheet, rowNumber);
  }
  return value;
}

function positiveNumberValue(
  row: Record<string, unknown>,
  field: string,
  sheet: string,
  rowNumber: number,
  required = false
): number | null {
  const value = numberValue(row, field, sheet, rowNumber, required);
  if (value !== null && value <= 0) {
    migrationError(field, `${field} must be positive`, sheet, rowNumber);
  }
  return value;
}

function nonNegativeIntegerValue(
  row: Record<string, unknown>,
  field: string,
  sheet: string,
  rowNumber: number,
  required = false
): number | null {
  const value = integerValue(row, field, sheet, rowNumber, required);
  if (value !== null && value < 0) {
    migrationError(field, `${field} cannot be negative`, sheet, rowNumber);
  }
  return value;
}

function enumValue(
  row: Record<string, unknown>,
  field: string,
  allowed: Set<string>,
  sheet: string,
  rowNumber: number,
  defaultValue?: string
): string {
  const value = stringValue(row[field]) || defaultValue;
  if (!value || !allowed.has(value)) {
    migrationError(
      field,
      `${field} must be one of: ${Array.from(allowed).join(', ')}`,
      sheet,
      rowNumber
    );
  }
  return value;
}

function boundedString(
  row: Record<string, unknown>,
  field: string,
  sheet: string,
  rowNumber: number,
  maxLength: number,
  required = false
): string | null {
  const value = required ? requiredString(row, field, sheet, rowNumber) : stringValue(row[field]);
  if (value && value.length > maxLength) {
    migrationError(field, `${field} cannot exceed ${maxLength} characters`, sheet, rowNumber);
  }
  return value;
}

function booleanValue(
  row: Record<string, unknown>,
  field: string,
  sheet: string,
  rowNumber: number,
  defaultValue = false
): boolean {
  const raw = row[field];
  if (isBlank(raw)) return defaultValue;
  if (typeof raw === 'boolean') return raw;
  const normalized = String(raw).trim().toLowerCase();
  if (['true', '1', 'yes', 'y'].includes(normalized)) return true;
  if (['false', '0', 'no', 'n'].includes(normalized)) return false;
  throw new DataMigrationError(`Invalid boolean in ${field}`, [
    { sheet, row: rowNumber, message: `${field} must be true/false, yes/no, or 1/0` },
  ]);
}

function dateValue(
  row: Record<string, unknown>,
  field: string,
  sheet: string,
  rowNumber: number,
  required = false
): Date | null {
  const raw = row[field];
  if (isBlank(raw)) {
    if (required) requiredString(row, field, sheet, rowNumber);
    return null;
  }

  let value: Date;
  if (raw instanceof Date) {
    value = raw;
  } else if (typeof raw === 'number') {
    value = new Date(Date.UTC(1899, 11, 30) + raw * 86_400_000);
  } else {
    value = new Date(String(raw).trim());
  }

  if (Number.isNaN(value.getTime())) {
    throw new DataMigrationError(`Invalid date in ${field}`, [
      { sheet, row: rowNumber, message: `${field} must be a valid date or ISO date string` },
    ]);
  }
  return value;
}

function inputId(row: Record<string, unknown>): string | null {
  return stringValue(row.id);
}

function isEmptyRow(row: Record<string, unknown>): boolean {
  return Object.values(row).every(isBlank);
}

/* ---------- Workbook Parser (Backward Compatible with Legacy Exports) ---------- */

function workbookRows(workbook: readonly Sheet<number>[]): MigrationRows {
  const knownNames = new Set<string>(Object.keys(DATA_MIGRATION_SHEETS));
  const unknownSheets = workbook
    .map(({ sheet }) => sheet)
    .filter((name) => name !== INSTRUCTIONS_SHEET && !knownNames.has(name));
  if (unknownSheets.length > 0) {
    throw new DataMigrationError(`Unsupported sheet(s): ${unknownSheets.join(', ')}`);
  }

  const result: MigrationRows = {};
  let totalRows = 0;

  for (const { sheet: sheetName, data: matrix } of workbook) {
    if (sheetName === INSTRUCTIONS_SHEET) continue;
    if (!Object.hasOwn(DATA_MIGRATION_SHEETS, sheetName)) continue;
    const definition = DATA_MIGRATION_SHEETS[sheetName as MigrationSheetName];

    if (matrix.length === 0) continue;
    const headerRow = (matrix[0] ?? []).map((value) =>
      String(value ?? '')
        .trim()
        .replace(/^\uFEFF/, '')
    );
    if (headerRow.length > MAX_IMPORT_COLUMNS) {
      throw new DataMigrationError(
        `A sheet cannot contain more than ${MAX_IMPORT_COLUMNS} columns`,
        [{ sheet: sheetName, row: 1, message: 'Too many columns' }]
      );
    }

    // Require only mandatory columns so legacy v1 exports without newer optional
    // columns (e.g. batchNumber, creditLimit, unitFactor) remain 100% importable.
    const missingRequired = definition.required.filter((header) => !headerRow.includes(header));
    if (missingRequired.length > 0) {
      throw new DataMigrationError(`Invalid ${sheetName} sheet headers`, [
        {
          sheet: sheetName,
          row: 1,
          message: `Missing required columns: ${missingRequired.join(', ')}`,
        },
      ]);
    }

    const rows: Record<string, unknown>[] = [];
    for (let index = 1; index < matrix.length; index += 1) {
      const values = matrix[index] ?? [];
      const row: Record<string, unknown> = {};
      headerRow.forEach((header, columnIndex) => {
        if (header && header !== '__proto__' && header !== 'constructor' && header !== 'prototype') {
          row[header] = values[columnIndex] ?? null;
        }
      });
      if (!isEmptyRow(row)) {
        rows.push(row);
        totalRows += 1;
      }
    }

    if (totalRows > MAX_IMPORT_ROWS) {
      throw new DataMigrationError(
        `Import is limited to ${MAX_IMPORT_ROWS.toLocaleString()} rows`
      );
    }
    result[sheetName as MigrationSheetName] = rows;
  }

  if (Object.keys(result).length === 0) {
    throw new DataMigrationError('No data sheets were found in the workbook');
  }

  return result;
}

export async function parseDataMigrationWorkbook(buffer: Buffer): Promise<MigrationRows> {
  try {
    const workbook = await readXlsxFile(buffer);
    return workbookRows(workbook);
  } catch (error) {
    if (error instanceof DataMigrationError) throw error;
    throw new DataMigrationError('The uploaded file is not a readable Excel workbook');
  }
}

/* ---------- Natural-Key Resolution Maps ---------- */

type ImportClient = Prisma.TransactionClient;

interface ImportMaps {
  usersById: Map<string, string>;
  usersByEmail: Map<string, string>;
  categoriesById: Map<string, string>;
  categoriesBySlug: Map<string, string>;
  categoriesByName: Map<string, string>;
  productsById: Map<string, string>;
  productsBySku: Map<string, string>;
  customersById: Map<string, string>;
  customersByPhone: Map<string, string>;
  suppliersById: Map<string, string>;
  suppliersByName: Map<string, string>;
  purchaseOrdersById: Map<string, string>;
  purchaseOrdersByPoNumber: Map<string, string>;
  salesById: Map<string, string>;
  salesByInvoice: Map<string, string>;
  promotionsById: Map<string, string>;
  promotionsByCode: Map<string, string>;
  quotationsById: Map<string, string>;
  quotationsByNumber: Map<string, string>;
  stocktakesById: Map<string, string>;
  stocktakesByNumber: Map<string, string>;
  expensesById: Map<string, string>;
  shiftsById: Map<string, string>;
}

function createImportMaps(): ImportMaps {
  return {
    usersById: new Map(),
    usersByEmail: new Map(),
    categoriesById: new Map(),
    categoriesBySlug: new Map(),
    categoriesByName: new Map(),
    productsById: new Map(),
    productsBySku: new Map(),
    customersById: new Map(),
    customersByPhone: new Map(),
    suppliersById: new Map(),
    suppliersByName: new Map(),
    purchaseOrdersById: new Map(),
    purchaseOrdersByPoNumber: new Map(),
    salesById: new Map(),
    salesByInvoice: new Map(),
    promotionsById: new Map(),
    promotionsByCode: new Map(),
    quotationsById: new Map(),
    quotationsByNumber: new Map(),
    stocktakesById: new Map(),
    stocktakesByNumber: new Map(),
    expensesById: new Map(),
    shiftsById: new Map(),
  };
}

function relationError(field: string, value: string, sheet: string, row: number): never {
  throw new DataMigrationError(`Cannot resolve ${field}: ${value}`, [
    { sheet, row, message: `${field} reference does not exist` },
  ]);
}

function track(map: Map<string, string>, input: string | null, actual: string): void {
  if (input) map.set(input, actual);
}

async function resolveUser(
  tx: ImportClient,
  raw: unknown,
  maps: ImportMaps,
  storeId: string,
  sheet: string,
  row: number
): Promise<string> {
  const value = stringValue(raw);
  if (!value) return relationError('userId', '', sheet, row);
  const byMap = maps.usersById.get(value) ?? maps.usersByEmail.get(value.toLowerCase());
  if (byMap) return byMap;
  const member = value.includes('@')
    ? await tx.storeMember.findFirst({
        where: { storeId, user: { email: value.toLowerCase() } },
        select: { userId: true },
      })
    : await tx.storeMember.findFirst({
        where: { storeId, userId: value },
        select: { userId: true },
      });
  if (!member) return relationError('userId', value, sheet, row);
  return member.userId;
}

async function resolveCategory(
  tx: ImportClient,
  raw: unknown,
  maps: ImportMaps,
  storeId: string,
  sheet: string,
  row: number
): Promise<string> {
  const value = stringValue(raw);
  if (!value) return relationError('categoryId', '', sheet, row);
  const byMap =
    maps.categoriesById.get(value) ??
    maps.categoriesBySlug.get(value) ??
    maps.categoriesByName.get(value);
  if (byMap) return byMap;
  const category = await tx.category.findFirst({
    where: { storeId, OR: [{ id: value }, { slug: value }, { name: value }] },
    select: { id: true },
  });
  if (!category) return relationError('categoryId', value, sheet, row);
  return category.id;
}

async function resolveProduct(
  tx: ImportClient,
  raw: unknown,
  maps: ImportMaps,
  storeId: string,
  sheet: string,
  row: number
): Promise<string> {
  const value = stringValue(raw);
  if (!value) return relationError('productId', '', sheet, row);
  const byMap =
    maps.productsById.get(value) ??
    maps.productsBySku.get(value) ??
    maps.productsBySku.get(value.toLowerCase());
  if (byMap) return byMap;
  const product = await tx.product.findFirst({
    where: {
      storeId,
      OR: [{ id: value }, { sku: { equals: value, mode: 'insensitive' } }],
    },
    select: { id: true, sku: true },
  });
  if (!product) return relationError('productId', value, sheet, row);
  maps.productsById.set(product.id, product.id);
  maps.productsBySku.set(product.sku.toLowerCase(), product.id);
  return product.id;
}

async function resolveCustomer(
  tx: ImportClient,
  raw: unknown,
  maps: ImportMaps,
  storeId: string,
  sheet: string,
  row: number
): Promise<string> {
  const value = stringValue(raw);
  if (!value) return relationError('customerId', '', sheet, row);
  const byMap = maps.customersById.get(value) ?? maps.customersByPhone.get(value);
  if (byMap) return byMap;
  const customer = await tx.customer.findFirst({
    where: { storeId, OR: [{ id: value }, { phone: value }] },
    select: { id: true },
  });
  if (!customer) return relationError('customerId', value, sheet, row);
  return customer.id;
}

async function resolveSupplier(
  tx: ImportClient,
  raw: unknown,
  maps: ImportMaps,
  storeId: string,
  sheet: string,
  row: number
): Promise<string> {
  const value = stringValue(raw);
  if (!value) return relationError('supplierId', '', sheet, row);
  const byMap = maps.suppliersById.get(value) ?? maps.suppliersByName.get(value.toLowerCase());
  if (byMap) return byMap;
  const supplier = await tx.supplier.findFirst({
    where: { storeId, OR: [{ id: value }, { name: value }] },
    select: { id: true },
  });
  if (!supplier) return relationError('supplierId', value, sheet, row);
  return supplier.id;
}

async function resolvePurchaseOrder(
  tx: ImportClient,
  raw: unknown,
  maps: ImportMaps,
  storeId: string,
  sheet: string,
  row: number
): Promise<string> {
  const value = stringValue(raw);
  if (!value) return relationError('purchaseOrderId', '', sheet, row);
  const byMap =
    maps.purchaseOrdersById.get(value) ?? maps.purchaseOrdersByPoNumber.get(value);
  if (byMap) return byMap;
  const po = await tx.purchaseOrder.findFirst({
    where: { storeId, OR: [{ id: value }, { poNumber: value }] },
    select: { id: true },
  });
  if (!po) return relationError('purchaseOrderId', value, sheet, row);
  return po.id;
}

async function resolveSale(
  tx: ImportClient,
  raw: unknown,
  maps: ImportMaps,
  storeId: string,
  sheet: string,
  row: number
): Promise<string> {
  const value = stringValue(raw);
  if (!value) return relationError('saleId', '', sheet, row);
  const byMap = maps.salesById.get(value) ?? maps.salesByInvoice.get(value);
  if (byMap) return byMap;
  const sale = await tx.sale.findFirst({
    where: { storeId, OR: [{ id: value }, { invoiceNumber: value }] },
    select: { id: true },
  });
  if (!sale) return relationError('saleId', value, sheet, row);
  return sale.id;
}

async function resolveShift(
  tx: ImportClient,
  raw: unknown,
  maps: ImportMaps,
  storeId: string,
  sheet: string,
  row: number
): Promise<string> {
  const value = stringValue(raw);
  if (!value) return relationError('shiftId', '', sheet, row);
  const byMap = maps.shiftsById.get(value);
  if (byMap) return byMap;
  const shift = await tx.shift.findFirst({
    where: { id: value, storeId },
    select: { id: true },
  });
  if (!shift) return relationError('shiftId', value, sheet, row);
  return shift.id;
}

async function resolveExpense(
  tx: ImportClient,
  raw: unknown,
  maps: ImportMaps,
  storeId: string,
  sheet: string,
  row: number
): Promise<string> {
  const value = stringValue(raw);
  if (!value) return relationError('expenseId', '', sheet, row);
  const byMap = maps.expensesById.get(value);
  if (byMap) return byMap;
  const expense = await tx.expense.findFirst({
    where: { id: value, storeId },
    select: { id: true },
  });
  if (!expense) return relationError('expenseId', value, sheet, row);
  return expense.id;
}

function assertEmail(
  value: string | null,
  field: string,
  sheet: string,
  rowNumber: number
): string | null {
  if (value && (!/^\S+@\S+\.\S+$/.test(value) || value.length > 200)) {
    migrationError(field, 'email must be a valid address', sheet, rowNumber);
  }
  return value;
}

function assertMoneyBalance(
  subtotal: number,
  discountAmount: number,
  taxAmount: number,
  totalAmount: number,
  paidAmount: number,
  changeAmount: number,
  status: string,
  sheet: string,
  rowNumber: number
): void {
  if (discountAmount > subtotal + 0.01) {
    migrationError('discountAmount', 'discount cannot exceed subtotal', sheet, rowNumber);
  }
  // Partially refunded, refunded, or voided sales may have a reduced totalAmount from prior partial refunds
  const expectedTotal = Math.round((subtotal - discountAmount + taxAmount) * 100) / 100;
  if (status === 'COMPLETED') {
    if (Math.abs(totalAmount - expectedTotal) > 0.01) {
      migrationError(
        'totalAmount',
        'totalAmount must equal subtotal - discountAmount + taxAmount',
        sheet,
        rowNumber
      );
    }
  } else if (totalAmount > expectedTotal + 0.01) {
    migrationError(
      'totalAmount',
      'totalAmount cannot exceed subtotal - discountAmount + taxAmount',
      sheet,
      rowNumber
    );
  }
  if (changeAmount > paidAmount + 0.01) {
    migrationError('changeAmount', 'changeAmount cannot exceed paidAmount', sheet, rowNumber);
  }
}

function passwordIsHash(value: string): boolean {
  return /^\$2[aby]\$\d{2}\$/.test(value);
}

/* ---------- Per-Sheet Importers ---------- */

async function importUsers(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  maps: ImportMaps,
  storeId: string
): Promise<number> {
  const storeRoles = await tx.storeRole.findMany({
    where: { storeId },
    select: { id: true, systemKey: true },
  });
  const roleBySystemKey = new Map(
    storeRoles.filter((r) => r.systemKey).map((r) => [r.systemKey!, r.id])
  );
  const fallbackRoleId =
    roleBySystemKey.get('CASHIER') ??
    roleBySystemKey.get('MANAGER') ??
    roleBySystemKey.get('OWNER') ??
    storeRoles[0]?.id;

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const id = inputId(row);
    const name = boundedString(row, 'name', 'Users', rowNumber, 100, true) as string;
    const email = requiredString(row, 'email', 'Users', rowNumber).toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 200) {
      migrationError('email', 'email must be a valid address', 'Users', rowNumber);
    }
    const password = boundedString(row, 'password', 'Users', rowNumber, 256);

    // Match ONLY users who already belong to THIS store (never mutate another tenant's users!)
    const existingMember =
      (id
        ? await tx.storeMember.findFirst({
            where: { storeId, userId: id },
            include: {
              storeRole: { select: { id: true, systemKey: true } },
              user: {
                select: {
                  id: true,
                  email: true,
                  role: true,
                  isActive: true,
                  isPlatformAdmin: true,
                  password: true,
                  storeMemberships: { select: { storeId: true } },
                },
              },
            },
          })
        : null) ??
      (await tx.storeMember.findFirst({
        where: { storeId, user: { email } },
        include: {
          storeRole: { select: { id: true, systemKey: true } },
          user: {
            select: {
              id: true,
              email: true,
              role: true,
              isActive: true,
              isPlatformAdmin: true,
              password: true,
              storeMemberships: { select: { storeId: true } },
            },
          },
        },
      }));

    if (!existingMember) {
      const globalEmailClash = await tx.user.findUnique({
        where: { email },
        select: { id: true },
      });
      if (globalEmailClash) {
        migrationError(
          'email',
          `email '${email}' already belongs to another ShwePOS account outside this store`,
          'Users',
          rowNumber
        );
      }
    }

    const existing = existingMember?.user ?? null;
    if (!existing && !password) {
      migrationError('password', 'password is required for a new user', 'Users', rowNumber);
    }
    if (password && !passwordIsHash(password) && !/^(?=.*[A-Za-z])(?=.*\d).{8,256}$/.test(password)) {
      migrationError(
        'password',
        'plain passwords must be 8-256 characters and contain a letter and number',
        'Users',
        rowNumber
      );
    }
    if (password && passwordIsHash(password) && !/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(password)) {
      migrationError('password', 'password hash is not a valid bcrypt hash', 'Users', rowNumber);
    }
    const hashedPassword = password
      ? passwordIsHash(password)
        ? password
        : await bcrypt.hash(password, 10)
      : existing?.password;
    if (!hashedPassword) migrationError('password', 'password is required', 'Users', rowNumber);

    const role = enumValue(row, 'role', USER_ROLES, 'Users', rowNumber, 'CASHIER');
    const isActive = booleanValue(row, 'isActive', 'Users', rowNumber, true);
    const targetSystemKey = role === 'ADMIN' ? 'OWNER' : role === 'MANAGER' ? 'MANAGER' : 'CASHIER';
    const targetRoleId = roleBySystemKey.get(targetSystemKey) ?? fallbackRoleId;
    if (!targetRoleId) {
      migrationError('role', 'store roles are not initialized for this store', 'Users', rowNumber);
    }

    const authChanged =
      !existing ||
      existing.email !== email ||
      existing.role !== role ||
      existing.isActive !== isActive ||
      existing.password !== hashedPassword;

    const parsedCreatedAt = dateValue(row, 'createdAt', 'Users', rowNumber);
    const data = {
      name,
      email,
      password: hashedPassword,
      role,
      phone: boundedString(row, 'phone', 'Users', rowNumber, 40),
      isActive,
      ...(authChanged ? { lastLoginAt: null } : {}),
      ...(parsedCreatedAt ? { createdAt: parsedCreatedAt } : {}),
      updatedAt: dateValue(row, 'updatedAt', 'Users', rowNumber) ?? new Date(),
    };

    let userId: string;
    if (existing && existingMember) {
      const hasOtherStores = existing.storeMemberships.some((m) => m.storeId !== storeId);
      const isProtectedGlobalUser = existing.isPlatformAdmin || hasOtherStores;
      // Preserve Custom Store Roles (systemKey === null) on round-trip re-import so backups never wipe custom RBAC
      const keepExistingCustomRole = existingMember.storeRole.systemKey === null;
      const nextStoreRoleId = keepExistingCustomRole ? existingMember.storeRoleId : targetRoleId;
      const nextIsOwner = keepExistingCustomRole
        ? existingMember.isOwner
        : targetSystemKey === 'OWNER';

      if (isProtectedGlobalUser) {
        // NEVER overwrite global password/email/isActive/role for multi-branch users or Platform Admins (C-5)
        await tx.storeMember.update({
          where: { id: existingMember.id },
          data: {
            storeRoleId: nextStoreRoleId,
            isOwner: nextIsOwner,
            isActive,
          },
        });
        userId = existing.id;
      } else {
        const updatedUser = await tx.user.update({
          where: { id: existing.id },
          data: authChanged ? { ...data, sessionVersion: { increment: 1 } } : data,
        });
        await tx.storeMember.update({
          where: { id: existingMember.id },
          data: {
            storeRoleId: nextStoreRoleId,
            isOwner: nextIsOwner,
            isActive,
          },
        });
        userId = updatedUser.id;
      }
    } else {
      const createdUser = await tx.user.create({
        data: {
          ...data,
          emailVerifiedAt: new Date(),
          defaultStoreId: storeId,
          createdAt: parsedCreatedAt ?? new Date(),
        },
      });
      await tx.storeMember.create({
        data: {
          storeId,
          userId: createdUser.id,
          storeRoleId: targetRoleId,
          isOwner: targetSystemKey === 'OWNER',
          isActive,
        },
      });
      userId = createdUser.id;
    }

    track(maps.usersById, id, userId);
    maps.usersByEmail.set(email, userId);
  }

  const activeOwners = await tx.storeMember.count({
    where: { storeId, isOwner: true, isActive: true, user: { isActive: true } },
  });
  if (activeOwners < 1) {
    throw new DataMigrationError('Import aborted: at least one active store owner must remain', [
      { sheet: 'Users', row: 2, message: 'At least one active ADMIN/Owner user is required' },
    ]);
  }

  return rows.length;
}

async function importCategories(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  maps: ImportMaps,
  storeId: string
): Promise<number> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const id = inputId(row);
    const name = boundedString(row, 'name', 'Categories', rowNumber, 100, true) as string;
    const slug = boundedString(row, 'slug', 'Categories', rowNumber, 100, true) as string;
    const existing =
      (id ? await tx.category.findFirst({ where: { id, storeId }, select: { id: true } }) : null) ??
      (await tx.category.findUnique({ where: { storeId_slug: { storeId, slug } }, select: { id: true } }));
    const parsedCreatedAt = dateValue(row, 'createdAt', 'Categories', rowNumber);
    const data = {
      name,
      nameMm: boundedString(row, 'nameMm', 'Categories', rowNumber, 100),
      description: boundedString(row, 'description', 'Categories', rowNumber, 500),
      slug,
      isActive: booleanValue(row, 'isActive', 'Categories', rowNumber, true),
      ...(parsedCreatedAt ? { createdAt: parsedCreatedAt } : {}),
    };
    const category = existing
      ? await tx.category.update({ where: { id: existing.id }, data })
      : await tx.category.create({
          data: { storeId, ...data, createdAt: parsedCreatedAt ?? new Date() },
        });
    track(maps.categoriesById, id, category.id);
    maps.categoriesBySlug.set(slug, category.id);
    maps.categoriesByName.set(name, category.id);
  }
  return rows.length;
}

async function importProducts(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  maps: ImportMaps,
  storeId: string
): Promise<number> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const id = inputId(row);
    const name = boundedString(row, 'name', 'Products', rowNumber, 200, true) as string;
    const sku = boundedString(row, 'sku', 'Products', rowNumber, 50, true) as string;
    const categoryId = await resolveCategory(tx, row.categoryId, maps, storeId, 'Products', rowNumber);
    const existing =
      (id ? await tx.product.findFirst({ where: { id, storeId }, select: { id: true, imageUrl: true } }) : null) ??
      (await tx.product.findFirst({
        where: { storeId, sku: { equals: sku, mode: 'insensitive' } },
        select: { id: true, imageUrl: true },
      }));
    const rawImageUrl = assertSafeMediaUrl(
      boundedString(row, 'imageUrl', 'Products', rowNumber, 500_000),
      'imageUrl',
      'Products',
      rowNumber
    );
    const resolvedImageUrl =
      rawImageUrl === MEDIA_OMITTED_MARKER ? existing?.imageUrl ?? null : rawImageUrl;
    const parsedCreatedAt = dateValue(row, 'createdAt', 'Products', rowNumber);
    const data = {
      name,
      nameMm: boundedString(row, 'nameMm', 'Products', rowNumber, 200),
      sku,
      barcode: boundedString(row, 'barcode', 'Products', rowNumber, 50),
      categoryId,
      costPrice: nonNegativeNumberValue(row, 'costPrice', 'Products', rowNumber) ?? 0,
      sellingPrice: nonNegativeNumberValue(row, 'sellingPrice', 'Products', rowNumber) ?? 0,
      stockQuantity: nonNegativeNumberValue(row, 'stockQuantity', 'Products', rowNumber) ?? 0,
      lowStockThreshold: nonNegativeNumberValue(row, 'lowStockThreshold', 'Products', rowNumber) ?? 10,
      unit: enumValue(row, 'unit', PRODUCT_UNITS, 'Products', rowNumber, 'pcs'),
      batchNumber: boundedString(row, 'batchNumber', 'Products', rowNumber, 100),
      expiryDate: dateValue(row, 'expiryDate', 'Products', rowNumber),
      imageUrl: resolvedImageUrl,
      isActive: booleanValue(row, 'isActive', 'Products', rowNumber, true),
      ...(parsedCreatedAt ? { createdAt: parsedCreatedAt } : {}),
      updatedAt: dateValue(row, 'updatedAt', 'Products', rowNumber) ?? new Date(),
    };
    if (!isFractionalUnit(data.unit)) {
      if (!Number.isInteger(data.stockQuantity)) {
        migrationError(
          'stockQuantity',
          `Fractional stockQuantity (${data.stockQuantity}) is not allowed for unit '${data.unit}'`,
          'Products',
          rowNumber
        );
      }
      if (!Number.isInteger(data.lowStockThreshold)) {
        migrationError(
          'lowStockThreshold',
          `Fractional lowStockThreshold (${data.lowStockThreshold}) is not allowed for unit '${data.unit}'`,
          'Products',
          rowNumber
        );
      }
    }
    const product = existing
      ? await tx.product.update({ where: { id: existing.id }, data })
      : await tx.product.create({
          data: { storeId, ...data, createdAt: parsedCreatedAt ?? new Date() },
        });
    track(maps.productsById, id, product.id);
    maps.productsBySku.set(sku.toLowerCase(), product.id);
  }
  return rows.length;
}

async function importProductUnits(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  maps: ImportMaps,
  storeId: string
): Promise<number> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const id = inputId(row);
    const productId = await resolveProduct(tx, row.productId, maps, storeId, 'ProductUnits', rowNumber);
    const parentProduct = await tx.product.findFirst({
      where: { id: productId, storeId },
      select: { unit: true },
    });
    const unitName = boundedString(row, 'unitName', 'ProductUnits', rowNumber, 50, true) as string;
    const existing =
      (id ? await tx.productUnit.findFirst({ where: { id, storeId }, select: { id: true } }) : null) ??
      (await tx.productUnit.findUnique({
        where: { productId_unitName: { productId, unitName } },
        select: { id: true },
      }));
    const parsedCreatedAt = dateValue(row, 'createdAt', 'ProductUnits', rowNumber);
    const data = {
      productId,
      unitName,
      nameMm: boundedString(row, 'nameMm', 'ProductUnits', rowNumber, 100),
      conversionFactor: positiveNumberValue(
        row,
        'conversionFactor',
        'ProductUnits',
        rowNumber,
        true
      ) as number,
      sellingPrice: nonNegativeNumberValue(
        row,
        'sellingPrice',
        'ProductUnits',
        rowNumber,
        true
      ) as number,
      barcode: boundedString(row, 'barcode', 'ProductUnits', rowNumber, 50),
      ...(parsedCreatedAt ? { createdAt: parsedCreatedAt } : {}),
      updatedAt: dateValue(row, 'updatedAt', 'ProductUnits', rowNumber) ?? new Date(),
    };
    if (
      parentProduct &&
      !isFractionalUnit(parentProduct.unit) &&
      !Number.isInteger(data.conversionFactor)
    ) {
      migrationError(
        'conversionFactor',
        `Fractional conversionFactor (${data.conversionFactor}) is not allowed for non-fractional base unit '${parentProduct.unit}'`,
        'ProductUnits',
        rowNumber
      );
    }
    if (existing) {
      await tx.productUnit.update({ where: { id: existing.id }, data });
    } else {
      await tx.productUnit.create({
        data: { storeId, ...data, createdAt: parsedCreatedAt ?? new Date() },
      });
    }
  }
  return rows.length;
}

async function importCustomers(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  maps: ImportMaps,
  storeId: string
): Promise<number> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const id = inputId(row);
    const name = boundedString(row, 'name', 'Customers', rowNumber, 200, true) as string;
    const phone = boundedString(row, 'phone', 'Customers', rowNumber, 40);
    const existing =
      (id ? await tx.customer.findFirst({ where: { id, storeId }, select: { id: true } }) : null) ??
      (phone
        ? await tx.customer.findUnique({
            where: { storeId_phone: { storeId, phone } },
            select: { id: true },
          })
        : null);
    const parsedCreatedAt = dateValue(row, 'createdAt', 'Customers', rowNumber);
    const data = {
      name,
      phone,
      email: assertEmail(
        boundedString(row, 'email', 'Customers', rowNumber, 200),
        'email',
        'Customers',
        rowNumber
      ),
      address: boundedString(row, 'address', 'Customers', rowNumber, 500),
      totalPurchases: nonNegativeNumberValue(row, 'totalPurchases', 'Customers', rowNumber) ?? 0,
      creditBalance: nonNegativeNumberValue(row, 'creditBalance', 'Customers', rowNumber) ?? 0,
      creditLimit: nonNegativeNumberValue(row, 'creditLimit', 'Customers', rowNumber),
      loyaltyPoints: nonNegativeIntegerValue(row, 'loyaltyPoints', 'Customers', rowNumber) ?? 0,
      ...(parsedCreatedAt ? { createdAt: parsedCreatedAt } : {}),
      updatedAt: dateValue(row, 'updatedAt', 'Customers', rowNumber) ?? new Date(),
    };
    const customer = existing
      ? await tx.customer.update({ where: { id: existing.id }, data })
      : await tx.customer.create({
          data: { storeId, ...data, createdAt: parsedCreatedAt ?? new Date() },
        });
    track(maps.customersById, id, customer.id);
    if (phone) maps.customersByPhone.set(phone, customer.id);
  }
  return rows.length;
}

async function importSuppliers(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  maps: ImportMaps,
  storeId: string
): Promise<number> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const id = inputId(row);
    const name = boundedString(row, 'name', 'Suppliers', rowNumber, 200, true) as string;
    const existing =
      (id ? await tx.supplier.findFirst({ where: { id, storeId }, select: { id: true } }) : null) ??
      (await tx.supplier.findFirst({ where: { storeId, name }, select: { id: true } }));
    const parsedCreatedAt = dateValue(row, 'createdAt', 'Suppliers', rowNumber);
    const data = {
      name,
      contactPerson: boundedString(row, 'contactPerson', 'Suppliers', rowNumber, 120),
      phone: boundedString(row, 'phone', 'Suppliers', rowNumber, 40),
      email: assertEmail(
        boundedString(row, 'email', 'Suppliers', rowNumber, 200),
        'email',
        'Suppliers',
        rowNumber
      ),
      address: boundedString(row, 'address', 'Suppliers', rowNumber, 500),
      creditBalance: nonNegativeNumberValue(row, 'creditBalance', 'Suppliers', rowNumber) ?? 0,
      notes: boundedString(row, 'notes', 'Suppliers', rowNumber, 500),
      isActive: booleanValue(row, 'isActive', 'Suppliers', rowNumber, true),
      ...(parsedCreatedAt ? { createdAt: parsedCreatedAt } : {}),
      updatedAt: dateValue(row, 'updatedAt', 'Suppliers', rowNumber) ?? new Date(),
    };
    const supplier = existing
      ? await tx.supplier.update({ where: { id: existing.id }, data })
      : await tx.supplier.create({
          data: { storeId, ...data, createdAt: parsedCreatedAt ?? new Date() },
        });
    track(maps.suppliersById, id, supplier.id);
    maps.suppliersByName.set(name.toLowerCase(), supplier.id);
  }
  return rows.length;
}

export function validatePurchaseOrderAmounts(params: {
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  status: string;
  rowNumber: number;
}): void {
  const { subtotal, discountAmount, totalAmount, paidAmount, dueAmount, status, rowNumber } = params;
  if (discountAmount > subtotal + 0.01) {
    migrationError(
      'discountAmount',
      'discountAmount cannot exceed subtotal',
      'PurchaseOrders',
      rowNumber
    );
  }
  const expectedTotal = Math.round((subtotal - discountAmount) * 100) / 100;
  if (Math.abs(totalAmount - expectedTotal) > 0.01) {
    migrationError(
      'totalAmount',
      'totalAmount must equal subtotal - discountAmount',
      'PurchaseOrders',
      rowNumber
    );
  }
  if (paidAmount > totalAmount + 0.01) {
    migrationError(
      'paidAmount',
      'paidAmount cannot exceed totalAmount',
      'PurchaseOrders',
      rowNumber
    );
  }
  if (status === 'CANCELLED') {
    if (dueAmount > 0.01) {
      migrationError(
        'dueAmount',
        'dueAmount must be 0 for CANCELLED purchase orders',
        'PurchaseOrders',
        rowNumber
      );
    }
  } else {
    const settledSum = Math.round((paidAmount + dueAmount) * 100) / 100;
    if (Math.abs(settledSum - totalAmount) > 0.01) {
      migrationError(
        'dueAmount',
        'paidAmount + dueAmount must equal totalAmount for RECEIVED purchase orders',
        'PurchaseOrders',
        rowNumber
      );
    }
  }
}

async function importPurchaseOrders(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  maps: ImportMaps,
  storeId: string
): Promise<number> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const id = inputId(row);
    const poNumber = boundedString(row, 'poNumber', 'PurchaseOrders', rowNumber, 50, true) as string;
    const supplierId = await resolveSupplier(
      tx,
      row.supplierId,
      maps,
      storeId,
      'PurchaseOrders',
      rowNumber
    );
    const userId = await resolveUser(tx, row.userId, maps, storeId, 'PurchaseOrders', rowNumber);
    const existing =
      (id ? await tx.purchaseOrder.findFirst({ where: { id, storeId }, select: { id: true } }) : null) ??
      (await tx.purchaseOrder.findUnique({
        where: { storeId_poNumber: { storeId, poNumber } },
        select: { id: true },
      }));

    const status = enumValue(row, 'status', PURCHASE_STATUSES, 'PurchaseOrders', rowNumber, 'RECEIVED');
    const subtotal = nonNegativeNumberValue(row, 'subtotal', 'PurchaseOrders', rowNumber) ?? 0;
    const discountAmount =
      nonNegativeNumberValue(row, 'discountAmount', 'PurchaseOrders', rowNumber) ?? 0;
    const totalAmount =
      nonNegativeNumberValue(row, 'totalAmount', 'PurchaseOrders', rowNumber) ??
      Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);
    const paidAmount = nonNegativeNumberValue(row, 'paidAmount', 'PurchaseOrders', rowNumber) ?? 0;
    const dueAmount =
      nonNegativeNumberValue(row, 'dueAmount', 'PurchaseOrders', rowNumber) ??
      (status === 'CANCELLED' ? 0 : Math.max(0, Math.round((totalAmount - paidAmount) * 100) / 100));

    validatePurchaseOrderAmounts({
      subtotal,
      discountAmount,
      totalAmount,
      paidAmount,
      dueAmount,
      status,
      rowNumber,
    });

    const parsedCreatedAt = dateValue(row, 'createdAt', 'PurchaseOrders', rowNumber);
    const data = {
      poNumber,
      supplierId,
      userId,
      subtotal,
      discountAmount,
      totalAmount,
      paidAmount,
      dueAmount,
      paymentMethod: enumValue(
        row,
        'paymentMethod',
        PURCHASE_PAYMENT_METHODS,
        'PurchaseOrders',
        rowNumber,
        'CASH'
      ),
      status,
      notes: boundedString(row, 'notes', 'PurchaseOrders', rowNumber, 500),
      ...(parsedCreatedAt ? { createdAt: parsedCreatedAt } : {}),
    };
    const po = existing
      ? await tx.purchaseOrder.update({ where: { id: existing.id }, data })
      : await tx.purchaseOrder.create({
          data: { storeId, ...data, createdAt: parsedCreatedAt ?? new Date() },
        });
    track(maps.purchaseOrdersById, id, po.id);
    maps.purchaseOrdersByPoNumber.set(poNumber, po.id);
  }
  return rows.length;
}

async function importPurchaseItems(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  maps: ImportMaps,
  storeId: string
): Promise<number> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const id = inputId(row);
    const purchaseOrderId = await resolvePurchaseOrder(
      tx,
      row.purchaseOrderId,
      maps,
      storeId,
      'PurchaseItems',
      rowNumber
    );
    const productId = await resolveProduct(tx, row.productId, maps, storeId, 'PurchaseItems', rowNumber);
    const purchaseProduct = await tx.product.findFirst({
      where: { id: productId, storeId },
      select: { unit: true },
    });
    const quantity = positiveNumberValue(
      row,
      'quantity',
      'PurchaseItems',
      rowNumber,
      true
    ) as number;
    if (purchaseProduct && !isFractionalUnit(purchaseProduct.unit) && !Number.isInteger(quantity)) {
      migrationError(
        'quantity',
        `Fractional quantity (${quantity}) is not allowed for unit '${purchaseProduct.unit}'`,
        'PurchaseItems',
        rowNumber
      );
    }
    const unitCost = nonNegativeNumberValue(
      row,
      'unitCost',
      'PurchaseItems',
      rowNumber,
      true
    ) as number;
    const expectedLineTotal = Math.round(quantity * unitCost * 100) / 100;
    const total =
      nonNegativeNumberValue(row, 'total', 'PurchaseItems', rowNumber) ?? expectedLineTotal;
    if (Math.abs(total - expectedLineTotal) > 0.01) {
      migrationError('total', 'line total must equal quantity * unitCost', 'PurchaseItems', rowNumber);
    }
    const data = {
      purchaseOrderId,
      productId,
      quantity,
      unitCost,
      total,
      batchNumber: boundedString(row, 'batchNumber', 'PurchaseItems', rowNumber, 100),
      expiryDate: dateValue(row, 'expiryDate', 'PurchaseItems', rowNumber),
    };
    const existing = id
      ? await tx.purchaseItem.findFirst({
          where: { id, purchaseOrder: { storeId } },
          select: { id: true },
        })
      : null;
    if (existing) {
      await tx.purchaseItem.update({ where: { id: existing.id }, data });
    } else {
      await tx.purchaseItem.create({ data });
    }
  }
  return rows.length;
}

async function importSupplierPayments(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  maps: ImportMaps,
  storeId: string
): Promise<number> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const id = inputId(row);
    const supplierId = await resolveSupplier(
      tx,
      row.supplierId,
      maps,
      storeId,
      'SupplierPayments',
      rowNumber
    );
    const userId = await resolveUser(tx, row.userId, maps, storeId, 'SupplierPayments', rowNumber);
    const parsedCreatedAt = dateValue(row, 'createdAt', 'SupplierPayments', rowNumber);
    const data = {
      supplierId,
      userId,
      amount: positiveNumberValue(row, 'amount', 'SupplierPayments', rowNumber, true) as number,
      method: enumValue(
        row,
        'method',
        SUPPLIER_PAYMENT_METHODS,
        'SupplierPayments',
        rowNumber,
        'CASH'
      ),
      reference: boundedString(row, 'reference', 'SupplierPayments', rowNumber, 100),
      notes: boundedString(row, 'notes', 'SupplierPayments', rowNumber, 500),
      ...(parsedCreatedAt ? { createdAt: parsedCreatedAt } : {}),
    };
    const existing = id
      ? await tx.supplierPayment.findFirst({ where: { id, storeId }, select: { id: true } })
      : null;
    if (existing) {
      await tx.supplierPayment.update({ where: { id: existing.id }, data });
    } else {
      await tx.supplierPayment.create({
        data: { storeId, ...data, createdAt: parsedCreatedAt ?? new Date() },
      });
    }
  }
  return rows.length;
}

async function importShifts(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  maps: ImportMaps,
  storeId: string
): Promise<number> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const id = inputId(row);
    const userId = await resolveUser(tx, row.userId, maps, storeId, 'Shifts', rowNumber);
    const status = enumValue(row, 'status', SHIFT_STATUSES, 'Shifts', rowNumber);
    const closedAt = dateValue(row, 'closedAt', 'Shifts', rowNumber);
    if (status === 'OPEN' && closedAt) {
      migrationError('closedAt', 'an OPEN shift cannot have closedAt', 'Shifts', rowNumber);
    }
    if (status === 'CLOSED' && !closedAt) {
      migrationError('closedAt', 'a CLOSED shift must have closedAt', 'Shifts', rowNumber);
    }
    const data = {
      userId,
      openingCash: nonNegativeNumberValue(row, 'openingCash', 'Shifts', rowNumber, true) as number,
      closingCash: nonNegativeNumberValue(row, 'closingCash', 'Shifts', rowNumber),
      expectedCash: numberValue(row, 'expectedCash', 'Shifts', rowNumber),
      actualCash: nonNegativeNumberValue(row, 'actualCash', 'Shifts', rowNumber),
      variance: numberValue(row, 'variance', 'Shifts', rowNumber),
      status,
      openedAt: dateValue(row, 'openedAt', 'Shifts', rowNumber, true) as Date,
      closedAt,
      notes: boundedString(row, 'notes', 'Shifts', rowNumber, 500),
    };
    const existing = id
      ? await tx.shift.findFirst({ where: { id, storeId }, select: { id: true } })
      : null;
    if (existing) {
      await tx.shift.update({ where: { id: existing.id }, data });
      track(maps.shiftsById, id, existing.id);
    } else {
      const shift = await tx.shift.create({ data: { storeId, ...data } });
      track(maps.shiftsById, id, shift.id);
      maps.shiftsById.set(shift.id, shift.id);
    }
  }
  const openShiftGroups = await tx.shift.groupBy({
    by: ['userId'],
    where: { storeId, status: 'OPEN' },
    _count: { _all: true },
  });
  if (openShiftGroups.some((g) => g._count._all > 1)) {
    throw new DataMigrationError(
      'Import aborted: a staff member cannot have more than one OPEN shift simultaneously',
      [{ sheet: 'Shifts', row: 2, message: 'Multiple OPEN shifts detected for the same userId' }],
      409
    );
  }
  return rows.length;
}

async function importSales(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  maps: ImportMaps,
  storeId: string
): Promise<number> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const id = inputId(row);
    const invoiceNumber = boundedString(row, 'invoiceNumber', 'Sales', rowNumber, 50, true) as string;
    const userId = await resolveUser(tx, row.userId, maps, storeId, 'Sales', rowNumber);
    const rawCustomerId = stringValue(row.customerId);
    const customerId = rawCustomerId
      ? await resolveCustomer(tx, rawCustomerId, maps, storeId, 'Sales', rowNumber)
      : null;
    const clientSaleId = boundedString(row, 'clientSaleId', 'Sales', rowNumber, 100);
    const existing =
      (id
        ? await tx.sale.findFirst({
            where: { id, storeId },
            select: { id: true, paymentReference: true, paymentProviderResponse: true },
          })
        : null) ??
      (await tx.sale.findUnique({
        where: { storeId_invoiceNumber: { storeId, invoiceNumber } },
        select: { id: true, paymentReference: true, paymentProviderResponse: true },
      }));

    const rawPromoId = stringValue(row.promotionId);
    let promotionId: string | null = null;
    if (rawPromoId) {
      promotionId =
        maps.promotionsById.get(rawPromoId) ??
        maps.promotionsByCode.get(rawPromoId.toUpperCase()) ??
        null;
      if (!promotionId) {
        const dbPromo = await tx.promotion.findFirst({
          where: { storeId, OR: [{ id: rawPromoId }, { code: rawPromoId.toUpperCase() }] },
          select: { id: true, code: true },
        });
        if (dbPromo) {
          promotionId = dbPromo.id;
          maps.promotionsById.set(dbPromo.id, dbPromo.id);
          if (dbPromo.code) maps.promotionsByCode.set(dbPromo.code.toUpperCase(), dbPromo.id);
        } else {
          relationError('promotionId', rawPromoId, 'Sales', rowNumber);
        }
      }
    }

    const status = enumValue(row, 'status', SALE_STATUSES, 'Sales', rowNumber, 'COMPLETED');
    const incomingPaymentRef = boundedString(row, 'paymentReference', 'Sales', rowNumber, 100);
    const incomingProviderRes = boundedString(
      row,
      'paymentProviderResponse',
      'Sales',
      rowNumber,
      2000
    );
    const parsedCreatedAt = dateValue(row, 'createdAt', 'Sales', rowNumber);
    const data = {
      invoiceNumber,
      clientSaleId,
      customerId,
      userId,
      subtotal: nonNegativeNumberValue(row, 'subtotal', 'Sales', rowNumber) ?? 0,
      discountAmount: nonNegativeNumberValue(row, 'discountAmount', 'Sales', rowNumber) ?? 0,
      taxAmount: nonNegativeNumberValue(row, 'taxAmount', 'Sales', rowNumber) ?? 0,
      totalAmount: nonNegativeNumberValue(row, 'totalAmount', 'Sales', rowNumber) ?? 0,
      paidAmount: nonNegativeNumberValue(row, 'paidAmount', 'Sales', rowNumber) ?? 0,
      dueAmount: nonNegativeNumberValue(row, 'dueAmount', 'Sales', rowNumber) ?? 0,
      changeAmount: nonNegativeNumberValue(row, 'changeAmount', 'Sales', rowNumber) ?? 0,
      pointsEarned: nonNegativeIntegerValue(row, 'pointsEarned', 'Sales', rowNumber) ?? 0,
      pointsRedeemed: nonNegativeIntegerValue(row, 'pointsRedeemed', 'Sales', rowNumber) ?? 0,
      promotionId,
      promotionCode: boundedString(row, 'promotionCode', 'Sales', rowNumber, 50),
      promotionDiscount: nonNegativeNumberValue(row, 'promotionDiscount', 'Sales', rowNumber) ?? 0,
      paymentMethod: enumValue(row, 'paymentMethod', PAYMENT_METHODS, 'Sales', rowNumber, 'CASH'),
      paymentStatus: enumValue(row, 'paymentStatus', PAYMENT_STATUSES, 'Sales', rowNumber, 'PAID'),
      paymentReference: incomingPaymentRef ?? existing?.paymentReference ?? null,
      paymentProviderResponse: incomingProviderRes ?? existing?.paymentProviderResponse ?? null,
      status,
      notes: boundedString(row, 'notes', 'Sales', rowNumber, 500),
      ...(parsedCreatedAt ? { createdAt: parsedCreatedAt } : {}),
    };
    if ((data.paymentMethod === 'CREDIT' || data.dueAmount > 0) && !data.customerId) {
      migrationError(
        'customerId',
        'customerId is required for CREDIT sales or invoices with dueAmount > 0',
        'Sales',
        rowNumber
      );
    }
    assertMoneyBalance(
      data.subtotal,
      data.discountAmount,
      data.taxAmount,
      data.totalAmount,
      data.paidAmount,
      data.changeAmount,
      status,
      'Sales',
      rowNumber
    );
    const sale = existing
      ? await tx.sale.update({ where: { id: existing.id }, data })
      : await tx.sale.create({
          data: { storeId, ...data, createdAt: parsedCreatedAt ?? new Date() },
        });
    track(maps.salesById, id, sale.id);
    maps.salesByInvoice.set(invoiceNumber, sale.id);
  }
  return rows.length;
}

async function importSaleItems(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  maps: ImportMaps,
  storeId: string
): Promise<number> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const id = inputId(row);
    const saleId = await resolveSale(tx, row.saleId, maps, storeId, 'SaleItems', rowNumber);
    const productId = await resolveProduct(tx, row.productId, maps, storeId, 'SaleItems', rowNumber);
    const quantity = positiveNumberValue(row, 'quantity', 'SaleItems', rowNumber, true) as number;
    const refundedQuantity =
      nonNegativeNumberValue(row, 'refundedQuantity', 'SaleItems', rowNumber) ?? 0;
    if (refundedQuantity > quantity + 0.001) {
      migrationError(
        'refundedQuantity',
        'refundedQuantity cannot exceed quantity',
        'SaleItems',
        rowNumber
      );
    }
    const unitFactor = positiveNumberValue(row, 'unitFactor', 'SaleItems', rowNumber) ?? 1;
    const data = {
      saleId,
      productId,
      quantity,
      refundedQuantity,
      unitName: boundedString(row, 'unitName', 'SaleItems', rowNumber, 50),
      unitFactor,
      unitPrice: nonNegativeNumberValue(row, 'unitPrice', 'SaleItems', rowNumber) ?? 0,
      costPrice: nonNegativeNumberValue(row, 'costPrice', 'SaleItems', rowNumber) ?? 0,
      discount: nonNegativeNumberValue(row, 'discount', 'SaleItems', rowNumber) ?? 0,
      total: nonNegativeNumberValue(row, 'total', 'SaleItems', rowNumber) ?? 0,
    };
    const expectedLineTotal =
      Math.round(Math.max(0, data.unitPrice * quantity - data.discount) * 100) / 100;
    const expectedMmkLineTotal = calculateLineAmounts(
      data.unitPrice,
      quantity,
      data.discount
    ).total;
    if (
      Math.abs(data.total - expectedLineTotal) > 0.01 &&
      Math.abs(data.total - expectedMmkLineTotal) > 0.01
    ) {
      migrationError(
        'total',
        'line total must equal unitPrice * quantity - discount',
        'SaleItems',
        rowNumber
      );
    }
    const existing = id
      ? await tx.saleItem.findFirst({ where: { id, sale: { storeId } }, select: { id: true } })
      : null;
    if (existing) {
      await tx.saleItem.update({ where: { id: existing.id }, data });
    } else {
      await tx.saleItem.create({ data });
    }
  }
  return rows.length;
}

async function importSalePayments(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  maps: ImportMaps,
  storeId: string
): Promise<number> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const id = inputId(row);
    const rawSaleId = stringValue(row.saleId);
    const rawCustomerId = stringValue(row.customerId);
    const rawShiftId = stringValue(row.shiftId);
    const saleId = rawSaleId ? await resolveSale(tx, rawSaleId, maps, storeId, 'SalePayments', rowNumber) : null;
    const customerId = rawCustomerId
      ? await resolveCustomer(tx, rawCustomerId, maps, storeId, 'SalePayments', rowNumber)
      : null;
    const shiftId = rawShiftId
      ? await resolveShift(tx, rawShiftId, maps, storeId, 'SalePayments', rowNumber)
      : null;
    const userId = await resolveUser(tx, row.userId, maps, storeId, 'SalePayments', rowNumber);

    const parsedCreatedAt = dateValue(row, 'createdAt', 'SalePayments', rowNumber);
    const data = {
      saleId,
      customerId,
      userId,
      shiftId,
      method: enumValue(row, 'method', SALE_PAYMENT_METHODS, 'SalePayments', rowNumber),
      amount: positiveNumberValue(row, 'amount', 'SalePayments', rowNumber, true) as number,
      reference: boundedString(row, 'reference', 'SalePayments', rowNumber, 100),
      type: enumValue(row, 'type', SALE_PAYMENT_TYPES, 'SalePayments', rowNumber, 'CHECKOUT'),
      notes: boundedString(row, 'notes', 'SalePayments', rowNumber, 500),
      ...(parsedCreatedAt ? { createdAt: parsedCreatedAt } : {}),
    };
    const existing = id
      ? await tx.salePayment.findFirst({ where: { id, storeId }, select: { id: true } })
      : null;
    if (existing) {
      await tx.salePayment.update({ where: { id: existing.id }, data });
    } else {
      await tx.salePayment.create({
        data: { storeId, ...data, createdAt: parsedCreatedAt ?? new Date() },
      });
    }
  }
  return rows.length;
}

async function importSaleAdjustments(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  maps: ImportMaps,
  storeId: string
): Promise<number> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const id = inputId(row);
    const parsedCreatedAt = dateValue(row, 'createdAt', 'SaleAdjustments', rowNumber);
    const data = {
      saleId: await resolveSale(tx, row.saleId, maps, storeId, 'SaleAdjustments', rowNumber),
      approverUserId: await resolveUser(tx, row.approverUserId, maps, storeId, 'SaleAdjustments', rowNumber),
      type: enumValue(row, 'type', ADJUSTMENT_TYPES, 'SaleAdjustments', rowNumber),
      reason: boundedString(row, 'reason', 'SaleAdjustments', rowNumber, 500, true) as string,
      amount: nonNegativeNumberValue(row, 'amount', 'SaleAdjustments', rowNumber, true) as number,
      paymentMethod: enumValue(row, 'paymentMethod', PAYMENT_METHODS, 'SaleAdjustments', rowNumber),
      paymentReversalStatus: enumValue(
        row,
        'paymentReversalStatus',
        REVERSAL_STATUSES,
        'SaleAdjustments',
        rowNumber,
        'PENDING'
      ),
      ...(parsedCreatedAt ? { createdAt: parsedCreatedAt } : {}),
    };
    const existing = id
      ? await tx.saleAdjustment.findFirst({ where: { id, storeId }, select: { id: true } })
      : null;
    if (existing) {
      await tx.saleAdjustment.update({ where: { id: existing.id }, data });
    } else {
      await tx.saleAdjustment.create({
        data: { storeId, ...data, createdAt: parsedCreatedAt ?? new Date() },
      });
    }
  }
  return rows.length;
}

async function importStockMovements(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  maps: ImportMaps,
  storeId: string
): Promise<number> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const id = inputId(row);
    const productId = await resolveProduct(tx, row.productId, maps, storeId, 'StockMovements', rowNumber);
    const userId = await resolveUser(tx, row.userId, maps, storeId, 'StockMovements', rowNumber);
    const rawSaleId = stringValue(row.saleId);
    const saleId = rawSaleId
      ? await resolveSale(tx, rawSaleId, maps, storeId, 'StockMovements', rowNumber)
      : null;
    const type = enumValue(row, 'type', MOVEMENT_TYPES, 'StockMovements', rowNumber);
    const quantity =
      type === 'ADJUSTMENT'
        ? (nonNegativeNumberValue(row, 'quantity', 'StockMovements', rowNumber, true) as number)
        : (positiveNumberValue(row, 'quantity', 'StockMovements', rowNumber, true) as number);

    const parsedCreatedAt = dateValue(row, 'createdAt', 'StockMovements', rowNumber);
    const data = {
      productId,
      userId,
      saleId,
      quantity,
      type,
      reason: boundedString(row, 'reason', 'StockMovements', rowNumber, 1000),
      previousStock: nonNegativeNumberValue(
        row,
        'previousStock',
        'StockMovements',
        rowNumber,
        true
      ) as number,
      newStock: nonNegativeNumberValue(
        row,
        'newStock',
        'StockMovements',
        rowNumber,
        true
      ) as number,
      ...(parsedCreatedAt ? { createdAt: parsedCreatedAt } : {}),
    };
    if (data.type === 'IN' || data.type === 'RETURN') {
      if (Math.abs(data.newStock - (data.previousStock + data.quantity)) > 0.001) {
        migrationError(
          'newStock',
          'IN/RETURN movement must increase stock by quantity',
          'StockMovements',
          rowNumber
        );
      }
    } else if (data.type === 'OUT') {
      if (Math.abs(data.newStock - (data.previousStock - data.quantity)) > 0.001) {
        migrationError(
          'newStock',
          'OUT movement must decrease stock by quantity',
          'StockMovements',
          rowNumber
        );
      }
    }
    const existing = id
      ? await tx.stockMovement.findFirst({ where: { id, storeId }, select: { id: true } })
      : null;
    if (existing) {
      await tx.stockMovement.update({ where: { id: existing.id }, data });
    } else {
      await tx.stockMovement.create({
        data: { storeId, ...data, createdAt: parsedCreatedAt ?? new Date() },
      });
    }
  }
  return rows.length;
}

async function importExpenses(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  maps: ImportMaps,
  storeId: string
): Promise<number> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const id = inputId(row);
    const userId = await resolveUser(tx, row.userId, maps, storeId, 'Expenses', rowNumber);
    const parsedDate = dateValue(row, 'date', 'Expenses', rowNumber);
    const parsedCreatedAt = dateValue(row, 'createdAt', 'Expenses', rowNumber);
    const data = {
      category: boundedString(row, 'category', 'Expenses', rowNumber, 100, true) as string,
      amount: positiveNumberValue(row, 'amount', 'Expenses', rowNumber, true) as number,
      description: boundedString(row, 'description', 'Expenses', rowNumber, 500),
      userId,
      ...(parsedDate ? { date: parsedDate } : {}),
      ...(parsedCreatedAt ? { createdAt: parsedCreatedAt } : {}),
    };
    const existing = id
      ? await tx.expense.findFirst({ where: { id, storeId }, select: { id: true } })
      : null;
    if (existing) {
      await tx.expense.update({ where: { id: existing.id }, data });
      track(maps.expensesById, id, existing.id);
    } else {
      const expense = await tx.expense.create({
        data: {
          storeId,
          ...data,
          date: parsedDate ?? new Date(),
          createdAt: parsedCreatedAt ?? new Date(),
        },
      });
      track(maps.expensesById, id, expense.id);
      maps.expensesById.set(expense.id, expense.id);
    }
  }
  return rows.length;
}

async function importCashDrawerMovements(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  maps: ImportMaps,
  storeId: string
): Promise<number> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const id = inputId(row);
    const rawShiftId = stringValue(row.shiftId);
    const rawSaleId = stringValue(row.saleId);
    const rawExpenseId = stringValue(row.expenseId);
    const shiftId = rawShiftId
      ? await resolveShift(tx, rawShiftId, maps, storeId, 'CashDrawerMovements', rowNumber)
      : null;
    const saleId = rawSaleId
      ? await resolveSale(tx, rawSaleId, maps, storeId, 'CashDrawerMovements', rowNumber)
      : null;
    const expenseId = rawExpenseId
      ? await resolveExpense(tx, rawExpenseId, maps, storeId, 'CashDrawerMovements', rowNumber)
      : null;
    const parsedCreatedAt = dateValue(row, 'createdAt', 'CashDrawerMovements', rowNumber);
    const data = {
      shiftId,
      saleId,
      expenseId,
      userId: await resolveUser(tx, row.userId, maps, storeId, 'CashDrawerMovements', rowNumber),
      type: enumValue(row, 'type', CASH_MOVEMENT_TYPES, 'CashDrawerMovements', rowNumber),
      amount: numberValue(row, 'amount', 'CashDrawerMovements', rowNumber, true) as number,
      reason: boundedString(row, 'reason', 'CashDrawerMovements', rowNumber, 1000),
      ...(parsedCreatedAt ? { createdAt: parsedCreatedAt } : {}),
    };

    if (!shiftId) {
      migrationError(
        'shiftId',
        'cash drawer movements must belong to a shift',
        'CashDrawerMovements',
        rowNumber
      );
    }
    if ((data.type === 'CASH_SALE' || data.type === 'REFUND' || data.type === 'VOID') && !saleId) {
      migrationError(
        'saleId',
        `${data.type} movement must reference a sale`,
        'CashDrawerMovements',
        rowNumber
      );
    }
    if ((data.type === 'REFUND' || data.type === 'VOID') && data.amount >= 0) {
      migrationError(
        'amount',
        `${data.type} movement amount must be negative`,
        'CashDrawerMovements',
        rowNumber
      );
    }
    if ((data.type === 'CASH_SALE' || data.type === 'PAID_IN') && data.amount <= 0) {
      migrationError(
        'amount',
        `${data.type} movement amount must be positive`,
        'CashDrawerMovements',
        rowNumber
      );
    }
    if ((data.type === 'OPENING' || data.type === 'CLOSING') && data.amount < 0) {
      migrationError(
        'amount',
        `${data.type} movement amount cannot be negative`,
        'CashDrawerMovements',
        rowNumber
      );
    }
    if (data.type === 'PAID_OUT') {
      if (data.amount === 0) {
        migrationError('amount', 'PAID_OUT movement amount cannot be zero', 'CashDrawerMovements', rowNumber);
      }
      if (!expenseId && !data.reason) {
        migrationError(
          'reason',
          'PAID_OUT movement needs an expense or reason',
          'CashDrawerMovements',
          rowNumber
        );
      }
    }

    const existing = id
      ? await tx.cashDrawerMovement.findFirst({ where: { id, storeId }, select: { id: true } })
      : null;
    if (existing) {
      await tx.cashDrawerMovement.update({ where: { id: existing.id }, data });
    } else {
      await tx.cashDrawerMovement.create({
        data: { storeId, ...data, createdAt: parsedCreatedAt ?? new Date() },
      });
    }
  }
  return rows.length;
}

async function importSettings(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  storeId: string
): Promise<number> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const existingSettings = await tx.settings.findUnique({
      where: { storeId },
      select: { mobileBankingQrUrl: true, logo: true },
    });
    const rawQrUrl = assertSafeMediaUrl(
      boundedString(row, 'mobileBankingQrUrl', 'Settings', rowNumber, 500_000),
      'mobileBankingQrUrl',
      'Settings',
      rowNumber
    );
    const rawLogo = assertSafeMediaUrl(
      boundedString(row, 'logo', 'Settings', rowNumber, 500_000),
      'logo',
      'Settings',
      rowNumber
    );
    const data = {
      businessName: boundedString(row, 'businessName', 'Settings', rowNumber, 200, true) as string,
      businessNameMm: boundedString(row, 'businessNameMm', 'Settings', rowNumber, 200),
      address: boundedString(row, 'address', 'Settings', rowNumber, 500),
      phone: boundedString(row, 'phone', 'Settings', rowNumber, 40),
      email: assertEmail(
        boundedString(row, 'email', 'Settings', rowNumber, 200),
        'email',
        'Settings',
        rowNumber
      ),
      taxRate: nonNegativeNumberValue(row, 'taxRate', 'Settings', rowNumber, true) as number,
      currencySymbol: boundedString(row, 'currencySymbol', 'Settings', rowNumber, 10, true) as string,
      loyaltyEnabled: booleanValue(row, 'loyaltyEnabled', 'Settings', rowNumber, true),
      loyaltyEarnRate: positiveNumberValue(row, 'loyaltyEarnRate', 'Settings', rowNumber) ?? 1000,
      loyaltyRedeemRate: positiveNumberValue(row, 'loyaltyRedeemRate', 'Settings', rowNumber) ?? 10,
      mobileBankingName:
        boundedString(row, 'mobileBankingName', 'Settings', rowNumber, 120) ?? 'KBZPay / WavePay',
      mobileBankingQrUrl:
        rawQrUrl === MEDIA_OMITTED_MARKER ? existingSettings?.mobileBankingQrUrl ?? null : rawQrUrl,
      logo: rawLogo === MEDIA_OMITTED_MARKER ? existingSettings?.logo ?? null : rawLogo,
      receiptFooter: boundedString(row, 'receiptFooter', 'Settings', rowNumber, 500),
    };
    if (data.taxRate > 100) {
      migrationError('taxRate', 'taxRate cannot exceed 100', 'Settings', rowNumber);
    }
    await tx.settings.upsert({
      where: { storeId },
      create: { storeId, ...data },
      update: data,
    });
  }
  return rows.length;
}

async function advanceInvoiceCounterMonotonic(
  tx: ImportClient,
  storeId: string,
  date: string,
  minCounter: number
): Promise<void> {
  if (minCounter <= 0) {
    await tx.$executeRaw`
      INSERT INTO "InvoiceCounter" ("storeId", "date", "counter")
      VALUES (${storeId}, ${date}, 0)
      ON CONFLICT ("storeId", "date") DO NOTHING
    `;
    return;
  }
  await tx.$executeRaw`
    INSERT INTO "InvoiceCounter" ("storeId", "date", "counter")
    VALUES (${storeId}, ${date}, ${minCounter})
    ON CONFLICT ("storeId", "date") DO UPDATE
    SET "counter" = GREATEST("InvoiceCounter"."counter", EXCLUDED."counter")
  `;
}

async function syncSequenceCountersFromImportedDocs(
  tx: ImportClient,
  storeId: string,
  rows: MigrationRows
): Promise<void> {
  const maxByDateKey = new Map<string, number>();
  const recordSeq = (dateKey: string, seqStr: string) => {
    const seq = Number.parseInt(seqStr, 10);
    if (!Number.isFinite(seq) || seq <= 0 || seq > MAX_MIGRATION_INTEGER) return;
    const prev = maxByDateKey.get(dateKey) ?? 0;
    if (seq > prev) maxByDateKey.set(dateKey, seq);
  };

  for (const row of rows.Sales ?? []) {
    const inv = stringValue(row.invoiceNumber);
    const m = inv ? /^INV-(\d{8})-(\d+)$/i.exec(inv) : null;
    if (m) recordSeq(m[1], m[2]);
  }
  for (const row of rows.PurchaseOrders ?? []) {
    const po = stringValue(row.poNumber);
    const m = po ? /^PO-(\d{8})-(\d+)$/i.exec(po) : null;
    if (m) recordSeq(`PO-${m[1]}`, m[2]);
  }
  for (const row of rows.StocktakeSessions ?? []) {
    const st = stringValue(row.sessionNumber);
    const m = st ? /^ST-(\d{8})-(\d+)$/i.exec(st) : null;
    if (m) recordSeq(`ST-${m[1]}`, m[2]);
  }
  for (const row of rows.Quotations ?? []) {
    const qt = stringValue(row.quoteNumber);
    const m = qt ? /^QT-(\d{8})-(\d+)$/i.exec(qt) : null;
    if (m) recordSeq(`QT-${m[1]}`, m[2]);
  }

  for (const [dateKey, maxSeq] of maxByDateKey.entries()) {
    await advanceInvoiceCounterMonotonic(tx, storeId, dateKey, maxSeq);
  }
}

async function importInvoiceCounters(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  storeId: string
): Promise<number> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const date = requiredString(row, 'date', 'InvoiceCounters', rowNumber);
    if (!/^(?:(?:PO|ST|QT)-)?\d{8}$/.test(date)) {
      migrationError(
        'date',
        'date must use YYYYMMDD, PO-YYYYMMDD, ST-YYYYMMDD, or QT-YYYYMMDD format',
        'InvoiceCounters',
        rowNumber
      );
    }
    const counter = nonNegativeIntegerValue(
      row,
      'counter',
      'InvoiceCounters',
      rowNumber,
      true
    ) as number;
    // CRITICAL (C-2): Never overwrite a higher live DB counter downward on re-import
    await advanceInvoiceCounterMonotonic(tx, storeId, date, counter);
  }
  return rows.length;
}

async function importPromotions(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  maps: ImportMaps,
  storeId: string
): Promise<number> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const id = inputId(row);
    const name = boundedString(row, 'name', 'Promotions', rowNumber, 150, true) as string;
    const code = boundedString(row, 'code', 'Promotions', rowNumber, 50)?.toUpperCase() || null;
    const rawCat = stringValue(row.categoryId);
    const rawProd = stringValue(row.productId);
    const categoryId = rawCat ? await resolveCategory(tx, rawCat, maps, storeId, 'Promotions', rowNumber) : null;
    const productId = rawProd ? await resolveProduct(tx, rawProd, maps, storeId, 'Promotions', rowNumber) : null;
    const existing =
      (id ? await tx.promotion.findFirst({ where: { id, storeId }, select: { id: true } }) : null) ??
      (code
        ? await tx.promotion.findUnique({
            where: { storeId_code: { storeId, code } },
            select: { id: true },
          })
        : null);
    const parsedCreatedAt = dateValue(row, 'createdAt', 'Promotions', rowNumber);
    const data = {
      name,
      nameMm: boundedString(row, 'nameMm', 'Promotions', rowNumber, 150),
      code,
      type: enumValue(row, 'type', PROMOTION_TYPES, 'Promotions', rowNumber),
      discountValue: nonNegativeNumberValue(row, 'discountValue', 'Promotions', rowNumber) ?? 0,
      minSpend: nonNegativeNumberValue(row, 'minSpend', 'Promotions', rowNumber),
      buyQty: nonNegativeIntegerValue(row, 'buyQty', 'Promotions', rowNumber),
      getQty: nonNegativeIntegerValue(row, 'getQty', 'Promotions', rowNumber),
      categoryId,
      productId,
      startDate: dateValue(row, 'startDate', 'Promotions', rowNumber, true) as Date,
      endDate: dateValue(row, 'endDate', 'Promotions', rowNumber, true) as Date,
      usageLimit: nonNegativeIntegerValue(row, 'usageLimit', 'Promotions', rowNumber),
      usedCount: nonNegativeIntegerValue(row, 'usedCount', 'Promotions', rowNumber) ?? 0,
      isActive: booleanValue(row, 'isActive', 'Promotions', rowNumber, true),
      ...(parsedCreatedAt ? { createdAt: parsedCreatedAt } : {}),
      updatedAt: dateValue(row, 'updatedAt', 'Promotions', rowNumber) ?? new Date(),
    };
    if (data.endDate.getTime() < data.startDate.getTime()) {
      migrationError('endDate', 'endDate cannot be earlier than startDate', 'Promotions', rowNumber);
    }
    if (
      (data.type === 'PERCENT_OFF' || data.type === 'MIN_SPEND_PERCENT') &&
      data.discountValue > 100
    ) {
      migrationError(
        'discountValue',
        'percentage discountValue cannot exceed 100',
        'Promotions',
        rowNumber
      );
    }
    if (
      data.type === 'BUY_X_GET_Y' &&
      ((data.buyQty ?? 0) < 1 || (data.getQty ?? 0) < 1)
    ) {
      migrationError(
        'buyQty',
        'BUY_X_GET_Y promotions require buyQty >= 1 and getQty >= 1',
        'Promotions',
        rowNumber
      );
    }
    const promo = existing
      ? await tx.promotion.update({ where: { id: existing.id }, data })
      : await tx.promotion.create({
          data: { storeId, ...data, createdAt: parsedCreatedAt ?? new Date() },
        });
    track(maps.promotionsById, id, promo.id);
    if (code) maps.promotionsByCode.set(code, promo.id);
  }
  return rows.length;
}

async function importQuotations(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  maps: ImportMaps,
  storeId: string
): Promise<number> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const id = inputId(row);
    const quoteNumber = boundedString(row, 'quoteNumber', 'Quotations', rowNumber, 50, true) as string;
    const userId = await resolveUser(tx, row.userId, maps, storeId, 'Quotations', rowNumber);
    const rawCustomer = stringValue(row.customerId);
    const customerId = rawCustomer ? await resolveCustomer(tx, rawCustomer, maps, storeId, 'Quotations', rowNumber) : null;
    const rawSale = stringValue(row.convertedSaleId);
    const convertedSaleId = rawSale ? await resolveSale(tx, rawSale, maps, storeId, 'Quotations', rowNumber) : null;
    const existing =
      (id ? await tx.quotation.findFirst({ where: { id, storeId }, select: { id: true } }) : null) ??
      (await tx.quotation.findUnique({
        where: { storeId_quoteNumber: { storeId, quoteNumber } },
        select: { id: true },
      }));
    const parsedCreatedAt = dateValue(row, 'createdAt', 'Quotations', rowNumber);
    const data = {
      quoteNumber,
      customerId,
      customerName: boundedString(row, 'customerName', 'Quotations', rowNumber, 200),
      customerPhone: boundedString(row, 'customerPhone', 'Quotations', rowNumber, 40),
      userId,
      subtotal: nonNegativeNumberValue(row, 'subtotal', 'Quotations', rowNumber) ?? 0,
      discountAmount: nonNegativeNumberValue(row, 'discountAmount', 'Quotations', rowNumber) ?? 0,
      taxAmount: nonNegativeNumberValue(row, 'taxAmount', 'Quotations', rowNumber) ?? 0,
      totalAmount: nonNegativeNumberValue(row, 'totalAmount', 'Quotations', rowNumber) ?? 0,
      status: enumValue(row, 'status', QUOTATION_STATUSES, 'Quotations', rowNumber, 'SENT'),
      validUntil: dateValue(row, 'validUntil', 'Quotations', rowNumber, true) as Date,
      convertedSaleId,
      notes: boundedString(row, 'notes', 'Quotations', rowNumber, 500),
      ...(parsedCreatedAt ? { createdAt: parsedCreatedAt } : {}),
      updatedAt: dateValue(row, 'updatedAt', 'Quotations', rowNumber) ?? new Date(),
    };
    const quote = existing
      ? await tx.quotation.update({ where: { id: existing.id }, data })
      : await tx.quotation.create({
          data: { storeId, ...data, createdAt: parsedCreatedAt ?? new Date() },
        });
    track(maps.quotationsById, id, quote.id);
    maps.quotationsByNumber.set(quoteNumber, quote.id);
  }
  return rows.length;
}

async function importQuotationItems(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  maps: ImportMaps,
  storeId: string
): Promise<number> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const id = inputId(row);
    const rawQuote = stringValue(row.quotationId);
    if (!rawQuote) relationError('quotationId', '', 'QuotationItems', rowNumber);
    let quotationId = maps.quotationsById.get(rawQuote) ?? maps.quotationsByNumber.get(rawQuote);
    if (!quotationId) {
      const q = await tx.quotation.findFirst({
        where: { storeId, OR: [{ id: rawQuote }, { quoteNumber: rawQuote }] },
        select: { id: true },
      });
      if (!q) relationError('quotationId', rawQuote, 'QuotationItems', rowNumber);
      quotationId = q.id;
    }
    const productId = await resolveProduct(tx, row.productId, maps, storeId, 'QuotationItems', rowNumber);
    const quantity = positiveNumberValue(row, 'quantity', 'QuotationItems', rowNumber, true) as number;
    const unitPrice = nonNegativeNumberValue(row, 'unitPrice', 'QuotationItems', rowNumber) ?? 0;
    const discount = nonNegativeNumberValue(row, 'discount', 'QuotationItems', rowNumber) ?? 0;
    const total =
      nonNegativeNumberValue(row, 'total', 'QuotationItems', rowNumber) ??
      Math.max(0, Math.round((unitPrice * quantity - discount) * 100) / 100);
    const data = {
      quotationId,
      productId,
      quantity,
      unitName: boundedString(row, 'unitName', 'QuotationItems', rowNumber, 50),
      unitFactor: positiveNumberValue(row, 'unitFactor', 'QuotationItems', rowNumber) ?? 1,
      unitPrice,
      discount,
      total,
    };
    const existing = id
      ? await tx.quotationItem.findFirst({
          where: { id, quotation: { storeId } },
          select: { id: true },
        })
      : null;
    if (existing) {
      await tx.quotationItem.update({ where: { id: existing.id }, data });
    } else {
      await tx.quotationItem.create({ data });
    }
  }
  return rows.length;
}

async function importStocktakeSessions(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  maps: ImportMaps,
  storeId: string
): Promise<number> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const id = inputId(row);
    const sessionNumber = boundedString(row, 'sessionNumber', 'StocktakeSessions', rowNumber, 50, true) as string;
    const userId = await resolveUser(tx, row.userId, maps, storeId, 'StocktakeSessions', rowNumber);
    const rawCompletedBy = stringValue(row.completedById);
    const completedById = rawCompletedBy
      ? await resolveUser(tx, rawCompletedBy, maps, storeId, 'StocktakeSessions', rowNumber)
      : null;
    const rawCategory = stringValue(row.categoryId);
    const categoryId = rawCategory
      ? await resolveCategory(tx, rawCategory, maps, storeId, 'StocktakeSessions', rowNumber)
      : null;
    const existing =
      (id ? await tx.stocktakeSession.findFirst({ where: { id, storeId }, select: { id: true } }) : null) ??
      (await tx.stocktakeSession.findUnique({
        where: { storeId_sessionNumber: { storeId, sessionNumber } },
        select: { id: true },
      }));
    const parsedCreatedAt = dateValue(row, 'createdAt', 'StocktakeSessions', rowNumber);
    const data = {
      sessionNumber,
      status: enumValue(row, 'status', STOCKTAKE_STATUSES, 'StocktakeSessions', rowNumber, 'IN_PROGRESS'),
      categoryId,
      userId,
      completedById,
      notes: boundedString(row, 'notes', 'StocktakeSessions', rowNumber, 500),
      totalItems: nonNegativeIntegerValue(row, 'totalItems', 'StocktakeSessions', rowNumber) ?? 0,
      varianceItems: nonNegativeIntegerValue(row, 'varianceItems', 'StocktakeSessions', rowNumber) ?? 0,
      totalVarianceValue: numberValue(row, 'totalVarianceValue', 'StocktakeSessions', rowNumber) ?? 0,
      ...(parsedCreatedAt ? { createdAt: parsedCreatedAt } : {}),
      completedAt: dateValue(row, 'completedAt', 'StocktakeSessions', rowNumber),
      updatedAt: dateValue(row, 'updatedAt', 'StocktakeSessions', rowNumber) ?? new Date(),
    };
    const sess = existing
      ? await tx.stocktakeSession.update({ where: { id: existing.id }, data })
      : await tx.stocktakeSession.create({
          data: { storeId, ...data, createdAt: parsedCreatedAt ?? new Date() },
        });
    track(maps.stocktakesById, id, sess.id);
    maps.stocktakesByNumber.set(sessionNumber, sess.id);
  }
  return rows.length;
}

async function importStocktakeItems(
  tx: ImportClient,
  rows: Record<string, unknown>[],
  maps: ImportMaps,
  storeId: string
): Promise<number> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 2;
    const id = inputId(row);
    const rawSess = stringValue(row.sessionId);
    if (!rawSess) relationError('sessionId', '', 'StocktakeItems', rowNumber);
    let sessionId = maps.stocktakesById.get(rawSess) ?? maps.stocktakesByNumber.get(rawSess);
    if (!sessionId) {
      const s = await tx.stocktakeSession.findFirst({
        where: { storeId, OR: [{ id: rawSess }, { sessionNumber: rawSess }] },
        select: { id: true },
      });
      if (!s) relationError('sessionId', rawSess, 'StocktakeItems', rowNumber);
      sessionId = s.id;
    }
    const productId = await resolveProduct(tx, row.productId, maps, storeId, 'StocktakeItems', rowNumber);
    const stockProduct = await tx.product.findFirst({
      where: { id: productId, storeId },
      select: { unit: true },
    });
    const existing =
      (id
        ? await tx.stocktakeItem.findFirst({
            where: { id, session: { storeId } },
            select: { id: true },
          })
        : null) ??
      (await tx.stocktakeItem.findUnique({
        where: { sessionId_productId: { sessionId, productId } },
        select: { id: true },
      }));
    const data = {
      sessionId,
      productId,
      systemQty: nonNegativeNumberValue(row, 'systemQty', 'StocktakeItems', rowNumber, true) as number,
      countedQty: nonNegativeNumberValue(row, 'countedQty', 'StocktakeItems', rowNumber),
      varianceQty: numberValue(row, 'varianceQty', 'StocktakeItems', rowNumber) ?? 0,
      unitCost: nonNegativeNumberValue(row, 'unitCost', 'StocktakeItems', rowNumber) ?? 0,
      varianceValue: numberValue(row, 'varianceValue', 'StocktakeItems', rowNumber) ?? 0,
      notes: boundedString(row, 'notes', 'StocktakeItems', rowNumber, 300),
    };
    if (stockProduct && !isFractionalUnit(stockProduct.unit)) {
      if (!Number.isInteger(data.systemQty)) {
        migrationError(
          'systemQty',
          `Fractional systemQty (${data.systemQty}) is not allowed for unit '${stockProduct.unit}'`,
          'StocktakeItems',
          rowNumber
        );
      }
      if (data.countedQty !== null && !Number.isInteger(data.countedQty)) {
        migrationError(
          'countedQty',
          `Fractional countedQty (${data.countedQty}) is not allowed for unit '${stockProduct.unit}'`,
          'StocktakeItems',
          rowNumber
        );
      }
    }
    if (existing) {
      await tx.stocktakeItem.update({ where: { id: existing.id }, data });
    } else {
      await tx.stocktakeItem.create({ data });
    }
  }
  return rows.length;
}

/* ---------- Atomic Transaction Runner ---------- */

export interface ImportDataMigrationOptions {
  planQuotas?: {
    maxProducts: number;
    maxUsers: number;
    maxMonthlySales?: number;
  };
  planFeatures?: {
    multiUnitPackaging?: boolean;
    suppliersAndPurchases?: boolean;
    stocktake?: boolean;
    promotions?: boolean;
    quotations?: boolean;
    creditLedger?: boolean;
    loyaltyPoints?: boolean;
  };
}

export async function importDataMigration(
  prisma: PrismaClient,
  rows: MigrationRows,
  storeId: string,
  options?: ImportDataMigrationOptions
): Promise<Record<string, number>> {
  const run = async (tx: Prisma.TransactionClient): Promise<Record<string, number>> => {
    const maps = createImportMaps();
    const summary: Record<string, number> = {};
    const pf = options?.planFeatures;

    if (pf) {
      if (rows.ProductUnits?.length && pf.multiUnitPackaging === false) {
        throw new DataMigrationError(
          'Import aborted: your current plan does not include Multi-Unit Packaging (ProductUnits sheet). Upgrade your plan or remove rows from ProductUnits.',
          [],
          403
        );
      }
      if (
        (rows.Suppliers?.length ||
          rows.PurchaseOrders?.length ||
          rows.PurchaseItems?.length ||
          rows.SupplierPayments?.length) &&
        pf.suppliersAndPurchases === false
      ) {
        throw new DataMigrationError(
          'Import aborted: your current plan does not include Suppliers & Purchases. Upgrade your plan or remove Supplier/Purchase sheets.',
          [],
          403
        );
      }
      if (rows.Promotions?.length && pf.promotions === false) {
        throw new DataMigrationError(
          'Import aborted: your current plan does not include Promotions & Auto-Discounts.',
          [],
          403
        );
      }
      if ((rows.Quotations?.length || rows.QuotationItems?.length) && pf.quotations === false) {
        throw new DataMigrationError(
          'Import aborted: your current plan does not include Proforma Quotations.',
          [],
          403
        );
      }
      if (
        (rows.StocktakeSessions?.length || rows.StocktakeItems?.length) &&
        pf.stocktake === false
      ) {
        throw new DataMigrationError(
          'Import aborted: your current plan does not include Physical Stocktake.',
          [],
          403
        );
      }
      const hasCreditRows =
        (rows.Customers ?? []).some(
          (r) => (Number(r.creditBalance) || 0) > 0 || (Number(r.creditLimit) || 0) > 0
        ) ||
        (rows.Sales ?? []).some(
          (r) =>
            String(r.paymentMethod ?? '').trim().toUpperCase() === 'CREDIT' ||
            (Number(r.dueAmount) || 0) > 0
        );
      if (hasCreditRows && pf.creditLedger === false) {
        throw new DataMigrationError(
          'Import aborted: your current plan does not include Customer Credit Ledger.',
          [],
          403
        );
      }
      const hasLoyaltyRows =
        (rows.Customers ?? []).some((r) => (Number(r.loyaltyPoints) || 0) > 0) ||
        (rows.Sales ?? []).some(
          (r) => (Number(r.pointsEarned) || 0) > 0 || (Number(r.pointsRedeemed) || 0) > 0
        );
      if (hasLoyaltyRows && pf.loyaltyPoints === false) {
        throw new DataMigrationError(
          'Import aborted: your current plan does not include Loyalty Points.',
          [],
          403
        );
      }
    }

    // Strict topological dependency order across all 24 sheets (strictly scoped to storeId)
    if (rows.Users) summary.Users = await importUsers(tx, rows.Users, maps, storeId);
    if (rows.Categories) summary.Categories = await importCategories(tx, rows.Categories, maps, storeId);
    if (rows.Products) summary.Products = await importProducts(tx, rows.Products, maps, storeId);

    // Enforce Store Plan Quotas atomically inside transaction so Excel import cannot bypass maxUsers / maxProducts (H-14)
    let lockedStore = false;
    const ensureStoreLocked = async () => {
      if (!lockedStore) {
        await tx.$executeRaw`SELECT 1 FROM "Store" WHERE "id" = ${storeId} FOR UPDATE`;
        lockedStore = true;
      }
    };

    if (options?.planQuotas) {
      const { maxUsers, maxProducts } = options.planQuotas;
      if ((rows.Users && maxUsers > 0) || (rows.Products && maxProducts > 0)) {
        await ensureStoreLocked();
      }
      if (rows.Users && maxUsers > 0) {
        const activeUsers = await tx.storeMember.count({
          where: { storeId, isActive: true, user: { isActive: true } },
        });
        if (activeUsers > maxUsers) {
          throw new DataMigrationError(
            `Import exceeds your plan limit of ${maxUsers} active staff member(s) (would result in ${activeUsers}). Upgrade your plan or reduce active rows in Users sheet.`,
            [],
            403
          );
        }
      }
      if (rows.Products && maxProducts > 0) {
        const activeProducts = await tx.product.count({
          where: { storeId, isActive: true },
        });
        if (activeProducts > maxProducts) {
          throw new DataMigrationError(
            `Import exceeds your plan limit of ${maxProducts} active product(s) (would result in ${activeProducts}). Upgrade your plan or reduce active rows in Products sheet.`,
            [],
            403
          );
        }
      }
    }
    if (rows.ProductUnits) {
      summary.ProductUnits = await importProductUnits(tx, rows.ProductUnits, maps, storeId);
    }
    if (rows.Products || rows.ProductUnits) {
      const [prodBarcodes, unitBarcodes] = await Promise.all([
        tx.product.findMany({
          where: { storeId, barcode: { not: null } },
          select: { barcode: true, sku: true },
        }),
        tx.productUnit.findMany({
          where: { storeId, barcode: { not: null } },
          select: { barcode: true, unitName: true },
        }),
      ]);
      const seenBarcodes = new Map<string, string>();
      for (const p of prodBarcodes) {
        if (!p.barcode) continue;
        const lowerBc = p.barcode.toLowerCase();
        const owner = seenBarcodes.get(lowerBc);
        if (owner) {
          throw new DataMigrationError(
            `Duplicate barcode '${p.barcode}' found across ${owner} and Product SKU '${p.sku}'`,
            [{ sheet: 'Products', row: 2, message: `Duplicate barcode '${p.barcode}'` }],
            409
          );
        }
        seenBarcodes.set(lowerBc, `Product SKU '${p.sku}'`);
      }
      for (const u of unitBarcodes) {
        if (!u.barcode) continue;
        const lowerBc = u.barcode.toLowerCase();
        const owner = seenBarcodes.get(lowerBc);
        if (owner) {
          throw new DataMigrationError(
            `Duplicate barcode '${u.barcode}' found across ${owner} and ProductUnit '${u.unitName}'`,
            [{ sheet: 'ProductUnits', row: 2, message: `Duplicate barcode '${u.barcode}'` }],
            409
          );
        }
        seenBarcodes.set(lowerBc, `ProductUnit '${u.unitName}'`);
      }
    }
    if (rows.Customers) summary.Customers = await importCustomers(tx, rows.Customers, maps, storeId);
    if (rows.Suppliers) summary.Suppliers = await importSuppliers(tx, rows.Suppliers, maps, storeId);
    if (rows.PurchaseOrders) {
      summary.PurchaseOrders = await importPurchaseOrders(tx, rows.PurchaseOrders, maps, storeId);
    }
    if (rows.PurchaseItems) {
      summary.PurchaseItems = await importPurchaseItems(tx, rows.PurchaseItems, maps, storeId);
    }
    if (rows.SupplierPayments) {
      summary.SupplierPayments = await importSupplierPayments(tx, rows.SupplierPayments, maps, storeId);
    }
    if (rows.Shifts) summary.Shifts = await importShifts(tx, rows.Shifts, maps, storeId);
    if (rows.Promotions) summary.Promotions = await importPromotions(tx, rows.Promotions, maps, storeId);
    if (rows.Sales) {
      summary.Sales = await importSales(tx, rows.Sales, maps, storeId);
      const maxMonthlySales = options?.planQuotas?.maxMonthlySales;
      if (maxMonthlySales && maxMonthlySales > 0) {
        await ensureStoreLocked();
        const { start, end } = getMyanmarCurrentMonthRange();
        const monthlySales = await tx.sale.count({
          where: {
            storeId,
            status: { not: 'VOIDED' },
            createdAt: { gte: start, lte: end },
          },
        });
        if (monthlySales > maxMonthlySales) {
          throw new DataMigrationError(
            `Import exceeds your plan limit of ${maxMonthlySales} monthly sales bill(s) for the current month (would result in ${monthlySales}). Upgrade your plan or reduce current-month rows in Sales sheet.`,
            [],
            403
          );
        }
      }
    }
    if (rows.SaleItems) summary.SaleItems = await importSaleItems(tx, rows.SaleItems, maps, storeId);
    if (rows.SalePayments) {
      summary.SalePayments = await importSalePayments(tx, rows.SalePayments, maps, storeId);
    }
    if (rows.SaleAdjustments) {
      summary.SaleAdjustments = await importSaleAdjustments(tx, rows.SaleAdjustments, maps, storeId);
    }
    if (rows.Quotations) summary.Quotations = await importQuotations(tx, rows.Quotations, maps, storeId);
    if (rows.QuotationItems) {
      summary.QuotationItems = await importQuotationItems(tx, rows.QuotationItems, maps, storeId);
    }
    if (rows.StocktakeSessions) {
      summary.StocktakeSessions = await importStocktakeSessions(tx, rows.StocktakeSessions, maps, storeId);
    }
    if (rows.StocktakeItems) {
      summary.StocktakeItems = await importStocktakeItems(tx, rows.StocktakeItems, maps, storeId);
    }
    if (rows.StockMovements) {
      summary.StockMovements = await importStockMovements(tx, rows.StockMovements, maps, storeId);
    }
    if (rows.Expenses) summary.Expenses = await importExpenses(tx, rows.Expenses, maps, storeId);
    if (rows.CashDrawerMovements) {
      summary.CashDrawerMovements = await importCashDrawerMovements(
        tx,
        rows.CashDrawerMovements,
        maps,
        storeId
      );
    }
    if (rows.Settings) summary.Settings = await importSettings(tx, rows.Settings, storeId);
    if (rows.InvoiceCounters) {
      summary.InvoiceCounters = await importInvoiceCounters(tx, rows.InvoiceCounters, storeId);
    }
    // Always sync InvoiceCounter sequences to at least the highest imported INV/PO/ST/QT numbers (C-2)
    await syncSequenceCountersFromImportedDocs(tx, storeId, rows);

    return summary;
  };

  return prisma.$transaction(run, { maxWait: 10_000, timeout: 120_000 });
}
