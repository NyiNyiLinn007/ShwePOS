import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateTax,
  extractProductInitials,
  formatCurrency,
  formatQuantity,
  getExpiryInfo,
  getFirstGrapheme,
  getInitials,
  getMyanmarDateCompact,
  getMyanmarDateKey,
  getMyanmarHour,
  isFractionalUnit,
  parseMyanmarDateBoundary,
  roundQuantity,
} from '@/lib/utils';
import { summarizeShiftCash } from '@/lib/shiftUtils';
import { buildCode128Bars, encodeCode128BCodes } from '@/lib/barcode';
import { getCartLineKey, useCartStore } from '@/store/cartStore';
import {
  DATA_MIGRATION_SHEETS,
  DataMigrationError,
  createDataMigrationWorkbook,
  parseDataMigrationWorkbook,
  validatePurchaseOrderAmounts,
  validateXlsxContainer,
  workbookBuffer,
} from '@/lib/dataMigration';
import { MEDIA_OMITTED_MARKER, sanitizeFormulaText } from '@/lib/dataMigrationWorkbook';
import {
  evaluateBestPromotion,
  type EvaluablePromotion,
  type PromoCartLine,
} from '@/lib/promotionEngine';
import { calculateMyanmarAgeDays, getAgingBucketKey } from '@/services/agingService';
import {
  calculateLineAmounts,
  calculateOrderTotals,
  computeRefundSettlement,
  roundMmk,
} from '@/lib/saleCalculator';
import { scopeStoreSettings } from '@/lib/storeSettings';
import { buildContentSecurityPolicy, generateCspNonce } from '@/lib/csp';
import {
  ALL_TRUE_PLAN_FEATURES,
  CASHIER_PERMISSIONS,
  EMPTY_PERMISSIONS,
  OWNER_PERMISSIONS,
} from '@/lib/permissions';
import { buildPrintDocumentHtml, escapePrintHtml } from '@/lib/print';
import {
  createHidWedgeBuffer,
  expandBarcodeLookupCandidates,
  normalizeScannedBarcode,
} from '@/lib/barcodeScanner';
import { isPublicPath } from '@/lib/auth.config';
import {
  THEME_ACCENTS,
  getThemeMetaColor,
  getThemePrimaryHex,
  isValidThemeAccent,
  useAppStore,
} from '@/lib/store';
import { escapeCsvCell } from '@/lib/csv';
import {
  createPurchaseOrderSchema,
  createQuotationSchema,
  createSaleSchema,
  createStoreFeedbackSchema,
  isSafeImageUrl,
  replyStoreFeedbackSchema,
  submitSubscriptionRequestSchema,
  updateCategorySchema,
  updateProductSchema,
  updatePromotionSchema,
  updateSaleStatusSchema,
  updateSupplierSchema,
} from '@/lib/validations';
import {
  calculateBillingRequestAmount,
  computeActiveAddonSlots,
  computeEffectiveStoreQuotas,
  computeNextAddonSlots,
  computeYearlySavedMonths,
} from '@/lib/planHelpers';
import { computeNetSalePaymentLegs } from '@/services/reportService';
import { isValidCsrfHeaders } from '@/lib/apiAuth';
import { classifyApiRequest, isInternalNavigationUrl } from '@/lib/loadingTracker';
import writeXlsxFile from 'write-excel-file/node';

describe('Myanmar Timezone Standardization (Asia/Yangon, UTC+6:30)', () => {
  it('converts UTC late evening (18:00 UTC) to next day 00:30 in Myanmar time', () => {
    const utcDate = '2026-11-10T18:00:00.000Z';
    assert.equal(getMyanmarDateKey(utcDate), '2026-11-11');
    assert.equal(getMyanmarDateCompact(utcDate), '20261111');
    assert.equal(getMyanmarHour(utcDate), 0);
  });

  it('parses YYYY-MM-DD start and end boundaries in UTC+6:30', () => {
    const start = parseMyanmarDateBoundary('2026-11-11', false);
    const end = parseMyanmarDateBoundary('2026-11-11', true);
    assert.ok(start);
    assert.ok(end);
    // 2026-11-11 00:00:00.000 MMT === 2026-11-10 17:30:00.000 UTC
    assert.equal(start.toISOString(), '2026-11-10T17:30:00.000Z');
    assert.equal(end.toISOString(), '2026-11-11T17:29:59.999Z');
  });
});

describe('Currency, Fractional Quantity & Expiry Helpers', () => {
  it('formats Myanmar Kyat currency with comma separators', () => {
    assert.equal(formatCurrency(1500), 'K 1,500');
    assert.equal(formatCurrency(0), 'K 0');
  });

  it('identifies fractional units and rounds to 3 decimal places', () => {
    assert.equal(isFractionalUnit('kg'), true);
    assert.equal(isFractionalUnit('liter'), true);
    assert.equal(isFractionalUnit('pcs'), false);
    assert.equal(roundQuantity(0.1 + 0.2), 0.3);
    assert.equal(formatQuantity(1.25, 'kg'), '1.25');
    assert.equal(formatQuantity(5.0, 'pcs'), '5');
  });

  it('evaluates product expiry status accurately', () => {
    const past = new Date(Date.now() - 5 * 86400_000).toISOString();
    const soon = new Date(Date.now() + 10 * 86400_000).toISOString();
    const future = new Date(Date.now() + 90 * 86400_000).toISOString();

    assert.equal(getExpiryInfo(past)?.status, 'expired');
    assert.equal(getExpiryInfo(soon)?.status, 'expiring_soon');
    assert.equal(getExpiryInfo(future)?.status, 'valid');
    assert.equal(getExpiryInfo(null), null);
  });
});

describe('Shift Cash Drawer Accounting (summarizeShiftCash)', () => {
  it('computes expectedCash = openingCash + cashSales + paidIn - paidOut - refunds', () => {
    const summary = summarizeShiftCash(50000, [
      { type: 'CASH_SALE', amount: 12000 },
      { type: 'CASH_SALE', amount: 8000 },
      { type: 'PAID_IN', amount: 5000 },
      { type: 'PAID_OUT', amount: 3000 },
      { type: 'REFUND', amount: -2000 },
    ]);

    assert.equal(summary.cashSales, 20000);
    assert.equal(summary.paidIn, 5000);
    assert.equal(summary.paidOut, 3000);
    assert.equal(summary.refunds, 2000);
    // 50,000 + 20,000 + 5,000 - 3,000 - 2,000 = 70,000
    assert.equal(summary.expectedCash, 70000);
  });
});

describe('Code-128B Barcode Encoder', () => {
  it('encodes Start B (104), modulo-103 checksum, and Stop (106)', () => {
    const codes = encodeCode128BCodes('PRD-01');
    assert.equal(codes[0], 104);
    assert.equal(codes[codes.length - 1], 106);
    const bars = buildCode128Bars('PRD-01');
    assert.ok(bars.length > 10);
  });
});

describe('POS Cart Store Calculations & Hold/Resume Queue', () => {
  it('calculates subtotal, percentage/fixed discounts, tax, and held bills', () => {
    const store = useCartStore.getState();
    store.clearCart();

    store.addItem({
      id: 'p1',
      name: 'Rice 5kg',
      nameMm: 'ဆန် ၅ ကီလို',
      sku: 'RICE-01',
      barcode: null,
      categoryId: 'cat-1',
      sellingPrice: 10000,
      stockQuantity: 20,
      lowStockThreshold: 2,
      unit: 'kg',
      imageUrl: null,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Update to fractional 1.5 kg => subtotal 15,000
    store.updateQuantity('p1', 1.5);
    assert.equal(useCartStore.getState().getSubtotal(), 15000);

    // 10% cart discount => 1,500 discount => 13,500 net
    store.setDiscountType('PERCENT');
    store.setDiscount(10);
    assert.equal(useCartStore.getState().getCartDiscountAmount(), 1500);
    const netTotal = useCartStore.getState().getTotal();
    assert.equal(netTotal, 13500);
    // With 5% tax on 13,500 => 675 tax => 14,175 total
    assert.equal(calculateTax(netTotal, 5), 675);

    // Hold and Resume bill
    const heldOk = useCartStore.getState().holdCurrentBill('Table 1');
    assert.equal(heldOk, true);
    assert.equal(useCartStore.getState().items.length, 0);
    assert.equal(useCartStore.getState().heldBills.length, 1);

    const heldId = useCartStore.getState().heldBills[0].id;
    useCartStore.getState().resumeHeldBill(heldId);
    assert.equal(useCartStore.getState().items.length, 1);
    assert.equal(useCartStore.getState().items[0].quantity, 1.5);
    store.clearCart();
  });

  it('supports custom unit price override and multi-unit wholesale packaging conversion', () => {
    const store = useCartStore.getState();
    store.clearCart();

    store.addItem({
      id: 'p2',
      name: 'Energy Drink',
      nameMm: null,
      sku: 'DRK-01',
      barcode: '8850001',
      categoryId: 'cat-1',
      costPrice: 700,
      sellingPrice: 1000,
      stockQuantity: 50,
      lowStockThreshold: 10,
      unit: 'pcs',
      imageUrl: null,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      productUnits: [
        {
          id: 'pu-carton',
          productId: 'p2',
          unitName: 'carton',
          nameMm: 'ဖာ',
          conversionFactor: 24,
          sellingPrice: 21500,
          barcode: '8850001-C24',
        },
      ],
    });

    // Switch to carton (24 pcs/carton => max 2 cartons from 50 base stock)
    useCartStore.getState().setItemUnit('p2', 'pu-carton');
    let item = useCartStore.getState().items[0];
    assert.equal(item.unit, 'carton');
    assert.equal(item.unitFactor, 24);
    assert.equal(item.unitPrice, 21500);

    // Try setting qty 5 cartons => clamped to 2 (50 / 24 = 2.08 -> floor 2)
    useCartStore.getState().updateQuantity('p2', 5);
    item = useCartStore.getState().items[0];
    assert.equal(item.quantity, 2);
    assert.equal(useCartStore.getState().getSubtotal(), 43000);

    // Override unit price to 20,000 K per carton => subtotal 40,000 K
    useCartStore.getState().updateUnitPrice('p2', 20000);
    item = useCartStore.getState().items[0];
    assert.equal(item.unitPrice, 20000);
    assert.equal(item.originalUnitPrice, 21500);
    assert.equal(useCartStore.getState().getSubtotal(), 40000);

    // Switch back to base unit => restores exact baseSellingPrice (1,000 K)
    useCartStore.getState().setItemUnit('p2', null);
    item = useCartStore.getState().items[0];
    assert.equal(item.unit, 'pcs');
    assert.equal(item.unitFactor, 1);
    assert.equal(item.unitPrice, 1000);
    store.clearCart();
  });
});

describe('Excel Data Migration v2.1 Workbook Formatting & Round-Trip', () => {
  it('generates a valid styled 24-sheet + Instructions workbook and round-trips all fields cleanly', async () => {
    const sampleDate = new Date('2026-11-23T08:30:00.000Z');
    const expiryDate = new Date('2027-06-30T00:00:00.000Z');
    const workbook = createDataMigrationWorkbook({
      Categories: [
        {
          id: 'cat-1',
          name: 'Beverages',
          nameMm: 'အချိုရည်',
          description: 'Cold drinks',
          slug: 'beverages',
          isActive: true,
          createdAt: sampleDate,
        },
      ],
      Products: [
        {
          id: 'prod-1',
          name: 'Energy Drink',
          nameMm: 'အားဖြည့်အချိုရည်',
          sku: 'DRK-001',
          barcode: '8850123456789',
          categoryId: 'beverages',
          costPrice: 700,
          sellingPrice: 1000,
          stockQuantity: 48.5,
          lowStockThreshold: 10,
          unit: 'pcs',
          batchNumber: 'B-2026-11',
          expiryDate,
          imageUrl: null,
          isActive: true,
          createdAt: sampleDate,
          updatedAt: sampleDate,
        },
      ],
      ProductUnits: [
        {
          id: 'pu-1',
          productId: 'DRK-001',
          unitName: 'carton',
          nameMm: 'ဖာ',
          conversionFactor: 24,
          sellingPrice: 22000,
          barcode: '8850123456796',
          createdAt: sampleDate,
          updatedAt: sampleDate,
        },
      ],
      Customers: [
        {
          id: 'cust-1',
          name: 'Daw Mya',
          phone: '09771234567',
          email: 'mya@example.com',
          address: 'Yangon',
          totalPurchases: 150000,
          creditBalance: 25000,
          creditLimit: 100000,
          loyaltyPoints: 150,
          createdAt: sampleDate,
          updatedAt: sampleDate,
        },
      ],
      Suppliers: [
        {
          id: 'sup-1',
          name: 'Golden Star Wholesale',
          contactPerson: 'U Hla',
          phone: '09440011223',
          email: null,
          address: 'Mandalay',
          creditBalance: 50000,
          notes: 'Net 15',
          isActive: true,
          createdAt: sampleDate,
          updatedAt: sampleDate,
        },
      ],
      InvoiceCounters: [
        { date: '20261123', counter: 12 },
        { date: 'PO-20261123', counter: 3 },
        { date: 'ST-20261124', counter: 1 },
        { date: 'QT-20261124', counter: 2 },
      ],
    });

    // 1 Instructions sheet + 24 operational data sheets = 25 sheets total
    assert.equal(Object.keys(DATA_MIGRATION_SHEETS).length, 24);
    assert.equal(workbook.length, 25);
    assert.equal(workbook[0].sheet, 'Instructions');

    const buffer = await workbookBuffer(workbook);
    assert.ok(buffer.length > 0);
    validateXlsxContainer(buffer);

    const parsed = await parseDataMigrationWorkbook(buffer);
    assert.equal(parsed.Products?.length, 1);
    assert.equal(parsed.Products?.[0].barcode, '8850123456789');
    assert.equal(parsed.Products?.[0].batchNumber, 'B-2026-11');
    assert.equal(parsed.Products?.[0].stockQuantity, 48.5);

    assert.equal(parsed.ProductUnits?.length, 1);
    assert.equal(parsed.ProductUnits?.[0].unitName, 'carton');
    assert.equal(parsed.ProductUnits?.[0].conversionFactor, 24);
    assert.equal(parsed.ProductUnits?.[0].barcode, '8850123456796');

    assert.equal(parsed.Customers?.length, 1);
    assert.equal(parsed.Customers?.[0].phone, '09771234567');
    assert.equal(parsed.Customers?.[0].creditBalance, 25000);
    assert.equal(parsed.Customers?.[0].creditLimit, 100000);

    assert.equal(parsed.Suppliers?.length, 1);
    assert.equal(parsed.Suppliers?.[0].name, 'Golden Star Wholesale');
    assert.equal(parsed.InvoiceCounters?.length, 4);
    assert.equal(parsed.InvoiceCounters?.[1].date, 'PO-20261123');
    assert.equal(parsed.InvoiceCounters?.[2].date, 'ST-20261124');
    assert.equal(parsed.InvoiceCounters?.[3].date, 'QT-20261124');
  });

  it('remains backward-compatible when parsing legacy v1 sheets missing newer optional columns', async () => {
    const legacyBuffer = await writeXlsxFile([
      {
        sheet: 'Customers',
        data: [
          ['id', 'name', 'phone', 'totalPurchases', 'loyaltyPoints'],
          ['c-legacy', 'U Ba', '09123456789', 5000, 5],
        ],
      },
      {
        sheet: 'Products',
        data: [
          ['id', 'name', 'sku', 'categoryId', 'sellingPrice', 'stockQuantity'],
          ['p-legacy', 'Legacy Tea', 'TEA-01', 'beverages', 1200, 10],
        ],
      },
    ]).toBuffer();

    const parsed = await parseDataMigrationWorkbook(legacyBuffer);
    assert.equal(parsed.Customers?.length, 1);
    assert.equal(parsed.Customers?.[0].name, 'U Ba');
    assert.equal(parsed.Products?.length, 1);
    assert.equal(parsed.Products?.[0].sku, 'TEA-01');
  });
});

describe('Promotions Engine (Best Single Discount, Non-Stacking)', () => {
  const now = new Date('2026-11-24T06:00:00.000Z');
  const start = new Date('2026-11-01T00:00:00.000Z');
  const end = new Date('2026-11-30T23:59:59.000Z');

  const lines: PromoCartLine[] = [
    { productId: 'p1', categoryId: 'cat-drink', quantity: 6, unitPrice: 1000, lineTotal: 6000 },
    { productId: 'p2', categoryId: 'cat-snack', quantity: 2, unitPrice: 5000, lineTotal: 10000 },
  ];

  const promos: EvaluablePromotion[] = [
    {
      id: 'promo-b5g1',
      name: 'Buy 5 Get 1 Free Drinks',
      code: null,
      type: 'BUY_X_GET_Y',
      discountValue: 0,
      buyQty: 5,
      getQty: 1,
      categoryId: 'cat-drink',
      startDate: start,
      endDate: end,
      isActive: true,
    },
    {
      id: 'promo-minspend',
      name: 'Spend 15k Save 2,500K',
      code: null,
      type: 'MIN_SPEND_FIXED',
      discountValue: 2500,
      minSpend: 15000,
      startDate: start,
      endDate: end,
      isActive: true,
    },
    {
      id: 'promo-vipcode',
      name: 'VIP 25% Code',
      code: 'VIP25',
      type: 'PERCENT_OFF',
      discountValue: 25,
      startDate: start,
      endDate: end,
      usageLimit: 10,
      usedCount: 2,
      isActive: true,
    },
  ];

  it('automatically picks the single highest auto-applied discount without stacking', () => {
    // Cart total = 16,000: B5G1 gives 1,000 K; MinSpend gives 2,500 K => Best Single = 2,500 K
    const res = evaluateBestPromotion(lines, promos, '', now);
    assert.equal(res.best?.promotion.id, 'promo-minspend');
    assert.equal(res.best?.discountAmount, 2500);
  });

  it('unlocks coupon code when entered and selects it if better than auto promos', () => {
    // VIP25 gives 25% of 16,000 = 4,000 K > 2,500 K
    const res = evaluateBestPromotion(lines, promos, 'vip25', now);
    assert.equal(res.codeMatched, true);
    assert.equal(res.best?.promotion.id, 'promo-vipcode');
    assert.equal(res.best?.discountAmount, 4000);
  });

  it('calculates Buy X Get Y free units cleanly on exact bundle multiples', () => {
    const res = evaluateBestPromotion([lines[0]], [promos[0]], '', now);
    assert.equal(res.best?.discountAmount, 1000);
  });
});

describe('AR/AP Aging Bucket Boundaries & Myanmar Calendar Days', () => {
  it('assigns exact day counts to 0-30, 31-60, 61-90, and 90+ buckets', () => {
    assert.equal(getAgingBucketKey(0), 'd0_30');
    assert.equal(getAgingBucketKey(30), 'd0_30');
    assert.equal(getAgingBucketKey(31), 'd31_60');
    assert.equal(getAgingBucketKey(60), 'd31_60');
    assert.equal(getAgingBucketKey(61), 'd61_90');
    assert.equal(getAgingBucketKey(90), 'd61_90');
    assert.equal(getAgingBucketKey(91), 'd90_plus');
  });

  it('computes exact calendar day differences across month boundaries without month-1 drift', () => {
    // 2026-03-01 to 2026-04-01 in MMT is exactly 31 days (d31_60)
    const mar1 = new Date('2026-03-01T06:00:00.000Z');
    const apr1 = new Date('2026-04-01T06:00:00.000Z');
    assert.equal(calculateMyanmarAgeDays(mar1, apr1), 31);
    assert.equal(getAgingBucketKey(calculateMyanmarAgeDays(mar1, apr1)), 'd31_60');

    // 2026-02-28 to 2026-03-30 in MMT is exactly 30 days (d0_30)
    const feb28 = new Date('2026-02-28T06:00:00.000Z');
    const mar30 = new Date('2026-03-30T06:00:00.000Z');
    assert.equal(calculateMyanmarAgeDays(feb28, mar30), 30);
    assert.equal(getAgingBucketKey(calculateMyanmarAgeDays(feb28, mar30)), 'd0_30');
  });
});

describe('Audit Regression Tests (MMK Calculator, Cart Coexistence, Mix-and-Match, XSS & Excel 32k)', () => {
  it('computes integer MMK totals identically (Math.round 0-decimal policy)', () => {
    assert.equal(roundMmk(-0), 0);
    // 1,205 K with 5% tax => 60.25 rounds to 60 => 1,265 K exact
    const line = calculateLineAmounts(1205, 1, 0);
    assert.equal(line.total, 1205);
    const totals = calculateOrderTotals({
      subtotal: line.gross,
      itemDiscountTotal: line.discount,
      cartDiscount: 0,
      promotionDiscount: 0,
      loyaltyDiscount: 0,
      taxRate: 5,
    });
    assert.equal(totals.taxAmount, 60);
    assert.equal(totals.totalAmount, 1265);

    // Fractional weight 0.3 kg x 10,001 K = 3,000.30 => 3,000 K
    assert.equal(calculateLineAmounts(10001, 0.3, 0).total, 3000);
  });

  it('keeps base unit and carton unit as separate cart lines & isolates held quotation/promo state', () => {
    const store = useCartStore.getState();
    store.clearCart();
    const cartonUnit = {
      id: 'u-carton-12',
      productId: 'p-drink',
      unitName: 'carton',
      nameMm: 'ဖာ',
      conversionFactor: 12,
      sellingPrice: 11000,
      barcode: '885000000012',
    };
    const product = {
      id: 'p-drink',
      name: 'Cola',
      nameMm: 'ကိုလာ',
      sku: 'COL-1',
      barcode: '885000000001',
      categoryId: 'cat-1',
      costPrice: 700,
      sellingPrice: 1000,
      stockQuantity: 15, // enough for 1 carton (12) + 3 loose pcs
      lowStockThreshold: 5,
      unit: 'pcs',
      imageUrl: null,
      isActive: true,
      createdAt: '',
      updatedAt: '',
      productUnits: [cartonUnit],
    };

    // Scan 1 carton then 1 loose pcs -> BOTH lines coexist without overwriting
    assert.equal(store.addItem(product, 1, cartonUnit), true);
    assert.equal(store.addItem(product, 1, null), true);
    assert.equal(useCartStore.getState().items.length, 2);
    assert.notEqual(
      getCartLineKey(useCartStore.getState().items[0]),
      getCartLineKey(useCartStore.getState().items[1])
    );

    // Try adding 5 more loose pcs -> clamped to 3 remaining base units (15 - 12 = 3)
    const looseKey = getCartLineKey(useCartStore.getState().items[1]);
    useCartStore.getState().updateQuantity(looseKey, 5);
    assert.equal(useCartStore.getState().items[1].quantity, 3);

    // Holding a bill with promoCode + activeQuotationId clears them from active cart and restores on resume
    useCartStore.getState().setPromoCode('VIP10');
    useCartStore.getState().loadQuotationItems(
      'quote-1',
      useCartStore.getState().items,
      500,
      { id: 'cust-1', name: 'Daw Mya', phone: '09123456' }
    );
    useCartStore.getState().setPromoCode('VIP10');
    assert.equal(useCartStore.getState().holdCurrentBill('Wholesale #1'), true);
    assert.equal(useCartStore.getState().activeQuotationId, null);
    assert.equal(useCartStore.getState().promoCode, '');
    assert.equal(useCartStore.getState().activeCustomer, null);

    const heldId = useCartStore.getState().heldBills[0].id;
    useCartStore.getState().resumeHeldBill(heldId);
    assert.equal(useCartStore.getState().activeQuotationId, 'quote-1');
    assert.equal(useCartStore.getState().promoCode, 'VIP10');
    assert.equal(useCartStore.getState().activeCustomer?.id, 'cust-1');
    useCartStore.getState().clearCart();
  });

  it('supports mix-and-match category BUY_X_GET_Y discounting cheapest eligible unit', () => {
    const promo: EvaluablePromotion = {
      id: 'mix-b2g1',
      name: 'Buy 2 Get 1 Drinks',
      code: null,
      type: 'BUY_X_GET_Y',
      discountValue: 0,
      buyQty: 2,
      getQty: 1,
      categoryId: 'cat-drink',
      startDate: new Date('2026-11-01T00:00:00Z'),
      endDate: new Date('2026-11-30T23:59:59Z'),
      isActive: true,
    };
    const mixLines: PromoCartLine[] = [
      { productId: 'p1', categoryId: 'cat-drink', quantity: 2, unitPrice: 1200, lineTotal: 2400 },
      { productId: 'p2', categoryId: 'cat-drink', quantity: 1, unitPrice: 600, lineTotal: 600 },
    ];
    const res = evaluateBestPromotion(mixLines, [promo], '', new Date('2026-11-24T06:00:00Z'));
    assert.equal(res.best?.discountAmount, 600);
  });

  it('escapes untrusted HTML/script payloads in print iframe titles', () => {
    const malicious = 'Mg</title><script>alert("xss")</script>';
    const escaped = escapePrintHtml(malicious);
    assert.equal(escaped.includes('<script>'), false);
    assert.equal(escaped.includes('</title>'), false);
    assert.equal(
      escaped,
      'Mg&lt;/title&gt;&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'
    );
  });

  it('replaces oversized >32K base64 media cells with MEDIA_OMITTED_MARKER in Excel exports', async () => {
    const hugeBase64 = 'data:image/png;base64,' + 'A'.repeat(40_000);
    const workbook = createDataMigrationWorkbook({
      Settings: [
        {
          id: 'default',
          businessName: 'ShwePOS',
          businessNameMm: 'ရွှေPOS',
          address: null,
          phone: null,
          email: null,
          taxRate: 0,
          currencySymbol: 'K',
          loyaltyEnabled: true,
          loyaltyEarnRate: 1000,
          loyaltyRedeemRate: 10,
          mobileBankingName: 'KBZPay',
          mobileBankingQrUrl: hugeBase64,
          logo: hugeBase64,
          receiptFooter: null,
        },
      ],
    });
    const buf = await workbookBuffer(workbook);
    const parsed = await parseDataMigrationWorkbook(buf);
    assert.equal(parsed.Settings?.[0].mobileBankingQrUrl, MEDIA_OMITTED_MARKER);
    assert.equal(parsed.Settings?.[0].logo, MEDIA_OMITTED_MARKER);
  });
});

describe('Medium/Low Audit Hardening Regressions', () => {
  it('neutralizes CSV spreadsheet formula injection while preserving negative numbers', () => {
    assert.equal(escapeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
    assert.equal(escapeCsvCell('+959123456'), `"'` + `+959123456"`);
    assert.equal(escapeCsvCell('@SUM(A1:A5)'), `"'@SUM(A1:A5)"`);
    assert.equal(escapeCsvCell('  -1+1'), `"'  -1+1"`);
    assert.equal(escapeCsvCell(-5000), '-5000');
    assert.equal(escapeCsvCell('Normal Customer'), '"Normal Customer"');
  });

  it('rejects SVG/javascript image URLs and permits safe raster data URLs and HTTPS URLs', () => {
    assert.equal(isSafeImageUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
    assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
    assert.equal(isSafeImageUrl('//evil.example/x.png'), false);
    assert.equal(isSafeImageUrl('data:image/webp;base64,UklGRh4AAABXRUJQ'), true);
    assert.equal(isSafeImageUrl('https://shwepos.vercel.app/logo.png'), true);
    assert.equal(isSafeImageUrl('/logo.png'), true);
  });

  it('evaluates getExpiryInfo using Myanmar calendar days without -0 between 00:00 and 06:29 MMT', () => {
    // 2026-11-24 01:30 MMT === 2026-11-23 19:00 UTC
    const nowMmt = new Date('2026-11-23T19:00:00.000Z');
    const expiredYesterday = parseMyanmarDateBoundary('2026-11-23', false)!;
    const infoExpired = getExpiryInfo(expiredYesterday, 30, nowMmt);
    assert.ok(infoExpired);
    assert.equal(infoExpired.status, 'expired');
    assert.equal(infoExpired.diffDays, -1);

    const expiresToday = parseMyanmarDateBoundary('2026-11-24', false)!;
    const infoToday = getExpiryInfo(expiresToday, 30, nowMmt);
    assert.ok(infoToday);
    assert.equal(infoToday.status, 'expiring_soon');
    assert.equal(Object.is(infoToday.diffDays, -0), false);
    assert.equal(infoToday.diffDays, 0);
  });

  it('evaluates MIN_SPEND_* promotions against post-cart-discount subtotal and returns coupon hints', () => {
    const minSpendPromo: EvaluablePromotion = {
      id: 'p-min50k',
      name: '5K Off 50K+',
      code: 'SAVE5K',
      type: 'MIN_SPEND_FIXED',
      discountValue: 5000,
      minSpend: 50000,
      startDate: new Date('2026-11-01T00:00:00Z'),
      endDate: new Date('2026-11-30T23:59:59Z'),
      isActive: true,
    };
    const lines: PromoCartLine[] = [
      { productId: 'p1', categoryId: 'c1', quantity: 1, unitPrice: 52000, lineTotal: 52000 },
    ];
    // With 0 cart discount (52,000 >= 50,000) => qualifies
    const qualified = evaluateBestPromotion(lines, [minSpendPromo], 'SAVE5K', new Date('2026-11-24T06:00:00Z'), 0);
    assert.equal(qualified.best?.discountAmount, 5000);
    assert.equal(qualified.codeFailureReason, null);

    // With 5,000 manual cart discount (47,000 < 50,000) => does NOT qualify and surfaces MIN_SPEND_NOT_MET
    const dropped = evaluateBestPromotion(lines, [minSpendPromo], 'SAVE5K', new Date('2026-11-24T06:00:00Z'), 5000);
    assert.equal(dropped.best, null);
    assert.equal(dropped.codeFailureReason, 'MIN_SPEND_NOT_MET');
  });

  it('excludes OPENING and CLOSING snapshot rows from summarizeShiftCash movementCount', () => {
    const summary = summarizeShiftCash(10000, [
      { type: 'OPENING', amount: 10000 },
      { type: 'CASH_SALE', amount: 5000 },
      { type: 'PAID_OUT', amount: 1000 },
      { type: 'CLOSING', amount: 14000 },
    ]);
    assert.equal(summary.expectedCash, 14000);
    assert.equal(summary.movementCount, 2);
  });

  it('classifies foreground API calls while silencing background polls and same-route links', () => {
    const origin = 'https://shwepos.vercel.app';
    assert.equal(classifyApiRequest('/api/auth/validate-session', 'GET', origin), 'ignore');
    assert.equal(classifyApiRequest('/api/inventory/low-stock-count', 'GET', origin), 'ignore');
    assert.equal(classifyApiRequest('/api/promotions/active', 'GET', origin), 'ignore');
    assert.equal(classifyApiRequest('/api/settings', 'GET', origin), 'ignore');
    assert.equal(classifyApiRequest('/api/settings', 'PUT', origin), 'mutation');
    assert.equal(classifyApiRequest('/api/sales', 'POST', origin), 'mutation');
    assert.equal(classifyApiRequest('/api/reports?startDate=2026-11-01', 'GET', origin), 'read');
    assert.equal(classifyApiRequest('https://external.example/api/test', 'GET', origin), 'ignore');

    assert.equal(isInternalNavigationUrl('/products', 'https://shwepos.vercel.app/sales'), true);
    assert.equal(isInternalNavigationUrl('/sales', 'https://shwepos.vercel.app/sales'), false);
    assert.equal(isInternalNavigationUrl('#section', 'https://shwepos.vercel.app/sales'), false);
    assert.equal(isInternalNavigationUrl('https://google.com', 'https://shwepos.vercel.app/sales'), false);
  });
});

describe('Audit v2 Critical & High Regressions', () => {
  it('keeps omitted fields undefined on Zod 4 partial update schemas (no default zero/reactivation overwrite)', () => {
    const prod = updateProductSchema.parse({ name: 'Renamed Rice' });
    assert.deepEqual(prod, { name: 'Renamed Rice' });
    assert.equal('costPrice' in prod, false);
    assert.equal('sellingPrice' in prod, false);
    assert.equal('unit' in prod, false);
    assert.equal('lowStockThreshold' in prod, false);
    assert.equal('isActive' in prod, false);

    const cat = updateCategorySchema.parse({ name: 'Beverages' });
    assert.deepEqual(cat, { name: 'Beverages' });
    assert.equal('isActive' in cat, false);

    const sup = updateSupplierSchema.parse({ name: 'Shwe Wholesale' });
    assert.deepEqual(sup, { name: 'Shwe Wholesale' });
    assert.equal('isActive' in sup, false);

    const promo = updatePromotionSchema.parse({ isActive: false });
    assert.deepEqual(promo, { isActive: false });
    assert.equal('discountValue' in promo, false);

    const po = createPurchaseOrderSchema.parse({
      supplierId: 'sup-1',
      items: [{ productId: 'prod-1', quantity: 2, unitCost: 1500 }],
      paymentMethod: 'CASH',
    });
    assert.equal(po.paidAmount, undefined);
  });

  it('reconciles per-sale payment breakdown across SPLIT, CREDIT+CASH, and cash-refunded non-cash partial refunds', () => {
    // 1. SPLIT non-cash (CARD 6,000 + MOBILE_BANKING 4,000), partial refund 3,000 (SPLIT) => net 7,000
    const splitNonCash = computeNetSalePaymentLegs(
      'SPLIT',
      7000,
      [
        { method: 'CARD', amount: 6000 },
        { method: 'MOBILE_BANKING', amount: 4000 },
      ],
      [{ amount: 3000, paymentMethod: 'SPLIT' }]
    );
    assert.equal(Math.round(splitNonCash.get('CARD') ?? 0), 4200);
    assert.equal(Math.round(splitNonCash.get('MOBILE_BANKING') ?? 0), 2800);

    // 2. CREDIT with upfront CASH (3,000 CASH + 7,000 CREDIT), partial refund 8,000 => CREDIT 0, CASH 2,000
    const creditWithCash = computeNetSalePaymentLegs(
      'CREDIT',
      2000,
      [
        { method: 'CASH', amount: 3000 },
        { method: 'CREDIT', amount: 7000 },
      ],
      [{ amount: 8000, paymentMethod: 'CASH' }]
    );
    assert.equal(Math.round(creditWithCash.get('CREDIT') ?? 0), 0);
    assert.equal(Math.round(creditWithCash.get('CASH') ?? 0), 2000);

    // 3. MOBILE_BANKING 10,000 partially refunded 3,000 in CASH => MOBILE_BANKING 7,000 (order-independent)
    const nonCashRefundedInCash = computeNetSalePaymentLegs(
      'MOBILE_BANKING',
      7000,
      [{ method: 'MOBILE_BANKING', amount: 10000 }],
      [{ amount: 3000, paymentMethod: 'CASH' }]
    );
    assert.equal(Math.round(nonCashRefundedInCash.get('MOBILE_BANKING') ?? 0), 7000);
    assert.equal(nonCashRefundedInCash.has('CASH'), false);
  });

  it('clears activeQuotationId, activeCustomer, discount, and promoCode when removing last item from cart', () => {
    useCartStore.getState().clearCart();
    useCartStore.getState().loadQuotationItems(
      'quote-99',
      [
        {
          productId: 'p-1',
          name: 'Coffee',
          nameMm: null,
          sku: 'CF-1',
          unitPrice: 5000,
          quantity: 1,
          discount: 0,
          maxStock: 10,
          unit: 'pcs',
          baseUnit: 'pcs',
          unitFactor: 1,
          imageUrl: null,
        },
      ],
      1000,
      { id: 'c-1', name: 'U Mya', phone: '09111' }
    );
    useCartStore.getState().setPromoCode('SAVE10');
    useCartStore.getState().removeItem('p-1');
    assert.equal(useCartStore.getState().items.length, 0);
    assert.equal(useCartStore.getState().activeQuotationId, null);
    assert.equal(useCartStore.getState().activeCustomer, null);
    assert.equal(useCartStore.getState().discount, 0);
    assert.equal(useCartStore.getState().promoCode, '');

    // Same invariant when decrementing last item to 0 via updateQuantity
    useCartStore.getState().loadQuotationItems(
      'quote-100',
      [
        {
          productId: 'p-2',
          name: 'Tea',
          nameMm: null,
          sku: 'TE-1',
          unitPrice: 3000,
          quantity: 1,
          discount: 0,
          maxStock: 10,
          unit: 'pcs',
          baseUnit: 'pcs',
          unitFactor: 1,
          imageUrl: null,
        },
      ],
      500,
      { id: 'c-2', name: 'Daw Aye', phone: '09222' }
    );
    useCartStore.getState().updateQuantity('p-2', 0);
    assert.equal(useCartStore.getState().items.length, 0);
    assert.equal(useCartStore.getState().activeQuotationId, null);
    assert.equal(useCartStore.getState().activeCustomer, null);
    assert.equal(useCartStore.getState().discount, 0);
    assert.equal(useCartStore.getState().promoCode, '');
  });

  it('prevents 0 K free samples from triggering BUY_X_GET_Y free slots on expensive items', () => {
    const b1g1: EvaluablePromotion = {
      id: 'b1g1',
      name: 'Buy 1 Get 1',
      code: null,
      type: 'BUY_X_GET_Y',
      discountValue: 0,
      buyQty: 1,
      getQty: 1,
      startDate: new Date('2026-11-01T00:00:00Z'),
      endDate: new Date('2026-11-30T23:59:59Z'),
      isActive: true,
    };
    const lines: PromoCartLine[] = [
      { productId: 'free-bag', categoryId: 'c1', quantity: 1, unitPrice: 0, lineTotal: 0 },
      { productId: 'expensive', categoryId: 'c1', quantity: 1, unitPrice: 50000, lineTotal: 50000 },
    ];
    const res = evaluateBestPromotion(lines, [b1g1], '', new Date('2026-11-24T06:00:00Z'));
    assert.equal(res.best, null);
  });

  it('normalizes integer alt-unit qty in setItemUnit and removes zombie zero-qty items in updateQuantity', () => {
    useCartStore.getState().clearCart();
    const oilUnit = {
      id: 'unit-jerrycan',
      productId: 'p-oil',
      unitName: 'jerrycan',
      nameMm: null,
      conversionFactor: 10,
      sellingPrice: 45000,
      barcode: null,
    };
    useCartStore.getState().addItem(
      {
        id: 'p-oil',
        name: 'Cooking Oil',
        nameMm: null,
        sku: 'OIL-1',
        barcode: null,
        categoryId: 'cat-1',
        costPrice: 3000,
        sellingPrice: 5000,
        stockQuantity: 50,
        lowStockThreshold: 5,
        unit: 'liter',
        imageUrl: null,
        isActive: true,
        createdAt: '',
        updatedAt: '',
        productUnits: [oilUnit],
      },
      1.5,
      null
    );
    useCartStore.getState().setItemUnit('p-oil:base', 'unit-jerrycan');
    assert.equal(Number.isInteger(useCartStore.getState().items[0].quantity), true);
    assert.equal(useCartStore.getState().items[0].quantity, 2);

    // Out-of-stock quotation line must be removed cleanly instead of staying as zombie quantity: 0
    useCartStore.getState().loadQuotationItems('qt-zero', [
      {
        productId: 'p-oos',
        name: 'OOS Item',
        nameMm: null,
        sku: 'OOS-1',
        unitPrice: 1000,
        quantity: 1,
        discount: 0,
        maxStock: 0,
        unit: 'pcs',
        baseUnit: 'pcs',
        unitFactor: 1,
        imageUrl: null,
      },
    ]);
    useCartStore.getState().updateQuantity('p-oos', 1);
    assert.equal(useCartStore.getState().items.length, 0);
    assert.equal(useCartStore.getState().activeQuotationId, null);
  });

  it('sanitizes leading whitespace/tab/CR Excel formula injections and enforces strict CSRF Origin/scheme', () => {
    assert.equal(sanitizeFormulaText(' =HYPERLINK("http://evil")'), `' =HYPERLINK("http://evil")`);
    assert.equal(sanitizeFormulaText('\t=CMD("calc")'), `'\t=CMD("calc")`);
    assert.equal(sanitizeFormulaText('Normal text'), 'Normal text');

    // Origin: null must NEVER fall back to Referer
    assert.equal(
      isValidCsrfHeaders({
        origin: 'null',
        referer: 'https://shwepos.vercel.app/settings',
        requestHost: 'shwepos.vercel.app',
        configuredUrls: ['https://shwepos.vercel.app'],
        isProduction: true,
      }),
      false
    );
    // HTTP downgrade origin must be rejected against HTTPS configured URL in production
    assert.equal(
      isValidCsrfHeaders({
        origin: 'http://shwepos.vercel.app',
        referer: null,
        requestHost: 'shwepos.vercel.app',
        configuredUrls: ['https://shwepos.vercel.app'],
        isProduction: true,
      }),
      false
    );
    // Exact HTTPS origin passes
    assert.equal(
      isValidCsrfHeaders({
        origin: 'https://shwepos.vercel.app',
        referer: null,
        requestHost: 'shwepos.vercel.app',
        configuredUrls: ['https://shwepos.vercel.app'],
        isProduction: true,
      }),
      true
    );

    // Audit v5 (L-1): Reject non-localhost HTTP origins in production even when configuredUrls is empty
    assert.equal(
      isValidCsrfHeaders({
        origin: 'http://shwepos.vercel.app',
        referer: null,
        requestHost: 'shwepos.vercel.app',
        configuredUrls: [],
        isProduction: true,
      }),
      false
    );
  });

  it('rejects overflow calendar dates in parseMyanmarDateBoundary and scales/clears quoted cart discounts (M-14, H-6, M-12)', () => {
    assert.equal(parseMyanmarDateBoundary('2026-02-31', false), null);
    assert.equal(parseMyanmarDateBoundary('2026-04-31', true), null);
    assert.ok(parseMyanmarDateBoundary('2026-02-28', false));

    useCartStore.getState().clearCart();
    useCartStore.getState().loadQuotationItems(
      'qt-partial',
      [
        {
          productId: 'p-a',
          lineKey: 'p-a:base:q',
          name: 'Item A',
          nameMm: null,
          sku: 'A-1',
          unitPrice: 5000,
          quantity: 1,
          discount: 0,
          maxStock: 10,
          unit: 'pcs',
          baseUnit: 'pcs',
          unitFactor: 1,
          imageUrl: null,
        },
        {
          productId: 'p-b',
          lineKey: 'p-b:base:q',
          name: 'Item B',
          nameMm: null,
          sku: 'B-1',
          unitPrice: 5000,
          quantity: 1,
          discount: 0,
          maxStock: 10,
          unit: 'pcs',
          baseUnit: 'pcs',
          unitFactor: 1,
          imageUrl: null,
        },
      ],
      1000,
      null
    );

    // Removing half of the quoted items scales the fixed quotation cart discount from 1,000 K -> 500 K
    useCartStore.getState().removeItem('p-a:base:q');
    assert.equal(useCartStore.getState().activeQuotationId, 'qt-partial');
    assert.equal(useCartStore.getState().discount, 500);

    // Removing the last quoted item clears activeQuotationId and resets cart discount to 0
    useCartStore.getState().removeItem('p-b:base:q');
    assert.equal(useCartStore.getState().activeQuotationId, null);
    assert.equal(useCartStore.getState().discount, 0);
  });

  it('validates real .xlsx Local File Headers and rejects spoofed >128MB Local Header zip bombs (H-1)', async () => {
    const workbook = createDataMigrationWorkbook({
      Categories: [],
      Products: [],
      ProductUnits: [],
      Customers: [],
      Suppliers: [],
      Users: [],
      Settings: [],
      Shifts: [],
      Sales: [],
      SaleItems: [],
      SalePayments: [],
      CashDrawerMovements: [],
      SaleAdjustments: [],
      StockMovements: [],
      Expenses: [],
      PurchaseOrders: [],
      PurchaseItems: [],
      SupplierPayments: [],
      StocktakeSessions: [],
      StocktakeItems: [],
      Promotions: [],
      Quotations: [],
      QuotationItems: [],
      InvoiceCounters: [],
    });
    const validBuffer = await workbookBuffer(workbook);
    assert.doesNotThrow(() => validateXlsxContainer(validBuffer));

    // Mutate the first Local File Header's uncompressed size (offset 22) to 200 MB while Central Directory stays small
    const tampered = Buffer.from(validBuffer);
    assert.equal(tampered.readUInt32LE(0), 0x04034b50);
    tampered.writeUInt32LE(200 * 1024 * 1024, 22);
    assert.throws(
      () => validateXlsxContainer(tampered),
      /invalid or oversized ZIP local entry/i
    );
  });

  it('extracts clean 2-character product monograms without punctuation or unit digits', () => {
    assert.equal(extractProductInitials('Eggs (10 pcs)'), 'EG');
    assert.equal(extractProductInitials('Coca-Cola 330ml'), 'CC');
    assert.equal(extractProductInitials('Head & Shoulders 200ml'), 'HS');
    assert.equal(extractProductInitials('Pepsi 330ml'), 'PE');
    assert.equal(extractProductInitials('Alpine Water 1L'), 'AW');
    assert.equal(extractProductInitials('7Up 330ml'), '7U');

    // Grapheme-safe Myanmar shop/user initials (never splits combining vowels)
    assert.equal(getFirstGrapheme('ရွှေမီနီမတ်'), 'ရွှေ');
    assert.equal(getFirstGrapheme('  ShwePOS'), 'S');
    assert.equal(getInitials('Min  Naing  Win'), 'MN');
    assert.equal(getInitials('(Admin) Mg'), 'AM');
    assert.equal(getInitials('ရွှေ မီနီ'), 'ရွှေမီ');
  });

  it('settles refunds on repaid CREDIT sales accurately across linked cash, non-cash, partial, and legacy unlinked repayments', () => {
    // 1. Fully repaid CREDIT sale via linked CASH DEBT_REPAYMENT => returns full cash from drawer on ORIGINAL
    const repaidCash = computeRefundSettlement({
      salePaymentMethod: 'CREDIT',
      refundMethod: 'ORIGINAL',
      refundAmount: 50000,
      currentDue: 0,
      payments: [
        { method: 'CREDIT', amount: 50000, type: 'CHECKOUT' },
        { method: 'CASH', amount: 50000, type: 'DEBT_REPAYMENT' },
      ],
      priorCashDrawerRefunds: 0,
    });
    assert.equal(repaidCash.requiresExplicitRefundMethod, false);
    assert.equal(repaidCash.debtReduction, 0);
    assert.equal(repaidCash.cashRefundOut, 50000);
    assert.equal(repaidCash.adjustmentPaymentMethod, 'CASH');

    // 2. Fully repaid CREDIT sale via linked MOBILE_BANKING => zero cash drawer outflow, adjustment records MOBILE_BANKING
    const repaidMobile = computeRefundSettlement({
      salePaymentMethod: 'CREDIT',
      refundMethod: 'ORIGINAL',
      refundAmount: 50000,
      currentDue: 0,
      payments: [
        { method: 'CREDIT', amount: 50000, type: 'CHECKOUT' },
        { method: 'MOBILE_BANKING', amount: 50000, type: 'DEBT_REPAYMENT' },
      ],
      priorCashDrawerRefunds: 0,
    });
    assert.equal(repaidMobile.requiresExplicitRefundMethod, false);
    assert.equal(repaidMobile.cashRefundOut, 0);
    assert.equal(repaidMobile.nonCashRefundOut, 50000);
    assert.equal(repaidMobile.adjustmentPaymentMethod, 'MOBILE_BANKING');

    // 3. Partially repaid CREDIT sale (20k CASH repaid, 30k still due) => 30k debt reduction + 20k cash out
    const partialRepaid = computeRefundSettlement({
      salePaymentMethod: 'CREDIT',
      refundMethod: 'ORIGINAL',
      refundAmount: 50000,
      currentDue: 30000,
      payments: [
        { method: 'CREDIT', amount: 50000, type: 'CHECKOUT' },
        { method: 'CASH', amount: 20000, type: 'DEBT_REPAYMENT' },
      ],
      priorCashDrawerRefunds: 0,
    });
    assert.equal(partialRepaid.requiresExplicitRefundMethod, false);
    assert.equal(partialRepaid.debtReduction, 30000);
    assert.equal(partialRepaid.cashRefundOut, 20000);
    assert.equal(partialRepaid.adjustmentPaymentMethod, 'SPLIT');

    // 4. Legacy unlinked repaid CREDIT sale (dueAmount=0, no linked DEBT_REPAYMENT row) => blocks silent 0 K ORIGINAL refund
    const legacyUnlinked = computeRefundSettlement({
      salePaymentMethod: 'CREDIT',
      refundMethod: 'ORIGINAL',
      refundAmount: 50000,
      currentDue: 0,
      payments: [{ method: 'CREDIT', amount: 50000, type: 'CHECKOUT' }],
      priorCashDrawerRefunds: 0,
    });
    assert.equal(legacyUnlinked.requiresExplicitRefundMethod, true);
    assert.equal(legacyUnlinked.untrackedRepaidAmount, 50000);

    // 5. Same legacy unlinked repaid CREDIT sale with explicit MOBILE_BANKING refund succeeds
    const legacyExplicitMobile = computeRefundSettlement({
      salePaymentMethod: 'CREDIT',
      refundMethod: 'MOBILE_BANKING',
      refundAmount: 50000,
      currentDue: 0,
      payments: [{ method: 'CREDIT', amount: 50000, type: 'CHECKOUT' }],
      priorCashDrawerRefunds: 0,
    });
    assert.equal(legacyExplicitMobile.requiresExplicitRefundMethod, false);
    assert.equal(legacyExplicitMobile.cashRefundOut, 0);
    assert.equal(legacyExplicitMobile.nonCashRefundOut, 50000);
    assert.equal(legacyExplicitMobile.adjustmentPaymentMethod, 'MOBILE_BANKING');
  });

  it('validates purchase order useCashDrawer option and least-privilege store settings scoping', () => {
    const poDefault = createPurchaseOrderSchema.parse({
      supplierId: 'sup-1',
      items: [{ productId: 'prod-1', quantity: 5, unitCost: 1000 }],
    });
    assert.equal(poDefault.paymentMethod, 'CASH');
    assert.equal(poDefault.useCashDrawer, false);

    const poDrawer = createPurchaseOrderSchema.parse({
      supplierId: 'sup-1',
      items: [{ productId: 'prod-1', quantity: 5, unitCost: 1000 }],
      paymentMethod: 'CASH',
      useCashDrawer: true,
    });
    assert.equal(poDrawer.useCashDrawer, true);

    const rawSettings = {
      businessName: 'Shwe Mini Mart',
      businessNameMm: 'ရွှေမီနီမတ်',
      address: 'Yangon',
      phone: '09123456789',
      email: 'owner@shwemart.mm',
      taxRate: 5,
      currencySymbol: 'K',
      logo: 'https://cdn.example.com/logo.png',
      receiptFooter: 'Thank you',
      loyaltyEnabled: true,
      loyaltyEarnRate: 1000,
      loyaltyRedeemRate: 10,
      mobileBankingQrUrl: 'https://cdn.example.com/qr.png',
      mobileBankingName: 'KBZPay',
    };

    // Owner / settings:view sees all settings including admin email
    const ownerView = scopeStoreSettings(rawSettings, 'Shwe Mini Mart', OWNER_PERMISSIONS, true, ALL_TRUE_PLAN_FEATURES);
    assert.equal(ownerView.email, 'owner@shwemart.mm');
    assert.equal(ownerView.taxRate, 5);
    assert.equal(ownerView.mobileBankingQrUrl, 'https://cdn.example.com/qr.png');

    // Cashier (POS access, no settings:view) gets operational POS/receipt fields with admin email redacted
    const cashierView = scopeStoreSettings(rawSettings, 'Shwe Mini Mart', CASHIER_PERMISSIONS, false, ALL_TRUE_PLAN_FEATURES);
    assert.equal(cashierView.email, null);
    assert.equal(cashierView.taxRate, 5);
    assert.equal(cashierView.mobileBankingQrUrl, 'https://cdn.example.com/qr.png');

    // Restricted non-POS, non-Settings role (e.g. warehouse clerk) gets shell branding only
    const warehousePerms = {
      ...EMPTY_PERMISSIONS,
      modules: {
        ...EMPTY_PERMISSIONS.modules,
        inventory: { view: true, edit: true, delete: false },
      },
    };
    const warehouseView = scopeStoreSettings(rawSettings, 'Shwe Mini Mart', warehousePerms, false, ALL_TRUE_PLAN_FEATURES);
    assert.equal(warehouseView.businessName, 'Shwe Mini Mart');
    assert.equal(warehouseView.currencySymbol, 'K');
    assert.equal(warehouseView.email, null);
    assert.equal(warehouseView.phone, null);
    assert.equal(warehouseView.address, null);
    assert.equal(warehouseView.taxRate, 0);
    assert.equal(warehouseView.mobileBankingQrUrl, null);
    assert.equal(warehouseView.loyaltyEnabled, false);
  });

  it('builds production nonce-based CSP without unsafe-inline or unsafe-eval in script-src', () => {
    const n1 = generateCspNonce();
    const n2 = generateCspNonce();
    assert.ok(n1.length >= 20);
    assert.notEqual(n1, n2);

    const prodCsp = buildContentSecurityPolicy(n1, false);
    const prodScriptSrc = prodCsp.split('; ').find((d) => d.startsWith('script-src ')) ?? '';
    assert.ok(prodScriptSrc.includes(`'nonce-${n1}'`));
    assert.ok(prodScriptSrc.includes("'strict-dynamic'"));
    assert.equal(prodScriptSrc.includes("'unsafe-inline'"), false);
    assert.equal(prodScriptSrc.includes("'unsafe-eval'"), false);

    const devCsp = buildContentSecurityPolicy(n1, true);
    const devScriptSrc = devCsp.split('; ').find((d) => d.startsWith('script-src ')) ?? '';
    assert.ok(devScriptSrc.includes(`'nonce-${n1}'`));
    assert.ok(devScriptSrc.includes("'unsafe-eval'"));
    assert.equal(devScriptSrc.includes("'unsafe-inline'"), false);
  });

  it('caps sale, refund, purchase, and quotation item arrays at 500 and validates PO migration paid/due invariants (SEC-2, BIZ-1)', () => {
    const oversizedSaleItems = Array.from({ length: 501 }, (_, i) => ({
      productId: `p-${i}`,
      quantity: 1,
    }));
    assert.equal(
      createSaleSchema.safeParse({
        items: oversizedSaleItems,
        paymentMethod: 'CASH',
        paidAmount: 1000,
      }).success,
      false
    );

    const oversizedRefundItems = Array.from({ length: 501 }, (_, i) => ({
      saleItemId: `si-${i}`,
      quantity: 1,
    }));
    assert.equal(
      updateSaleStatusSchema.safeParse({
        status: 'PARTIALLY_REFUNDED',
        reason: 'test',
        items: oversizedRefundItems,
      }).success,
      false
    );

    const oversizedPoItems = Array.from({ length: 501 }, (_, i) => ({
      productId: `p-${i}`,
      quantity: 1,
      unitCost: 100,
    }));
    assert.equal(
      createPurchaseOrderSchema.safeParse({
        supplierId: 'sup-1',
        items: oversizedPoItems,
      }).success,
      false
    );

    const oversizedQuoteItems = Array.from({ length: 501 }, (_, i) => ({
      productId: `p-${i}`,
      quantity: 1,
      unitPrice: 100,
    }));
    assert.equal(
      createQuotationSchema.safeParse({
        items: oversizedQuoteItems,
        validUntil: '2026-12-31',
      }).success,
      false
    );

    // BIZ-1: PO migration paid + due invariants
    assert.doesNotThrow(() =>
      validatePurchaseOrderAmounts({
        subtotal: 10000,
        discountAmount: 500,
        totalAmount: 9500,
        paidAmount: 4500,
        dueAmount: 5000,
        status: 'RECEIVED',
        rowNumber: 2,
      })
    );
    assert.throws(
      () =>
        validatePurchaseOrderAmounts({
          subtotal: 10000,
          discountAmount: 0,
          totalAmount: 10000,
          paidAmount: 3000,
          dueAmount: 3000,
          status: 'RECEIVED',
          rowNumber: 3,
        }),
      (err: unknown) =>
        err instanceof DataMigrationError &&
        /paidAmount \+ dueAmount must equal totalAmount/i.test(err.details?.[0]?.message ?? '')
    );
    assert.throws(
      () =>
        validatePurchaseOrderAmounts({
          subtotal: 10000,
          discountAmount: 0,
          totalAmount: 10000,
          paidAmount: 12000,
          dueAmount: 0,
          status: 'RECEIVED',
          rowNumber: 4,
        }),
      (err: unknown) =>
        err instanceof DataMigrationError &&
        /paidAmount cannot exceed totalAmount/i.test(err.details?.[0]?.message ?? '')
    );
    assert.doesNotThrow(() =>
      validatePurchaseOrderAmounts({
        subtotal: 10000,
        discountAmount: 0,
        totalAmount: 10000,
        paidAmount: 5000,
        dueAmount: 0,
        status: 'CANCELLED',
        rowNumber: 5,
      })
    );
    assert.throws(
      () =>
        validatePurchaseOrderAmounts({
          subtotal: 10000,
          discountAmount: 0,
          totalAmount: 10000,
          paidAmount: 0,
          dueAmount: 10000,
          status: 'CANCELLED',
          rowNumber: 6,
        }),
      (err: unknown) =>
        err instanceof DataMigrationError &&
        /dueAmount must be 0 for CANCELLED/i.test(err.details?.[0]?.message ?? '')
    );
  });

  it('normalizes AIM prefixes, expands UPC-A/EAN-13 candidates, and detects HID wedge barcode bursts', () => {
    assert.equal(normalizeScannedBarcode('  ]C18850999320015\r\n'), '8850999320015');
    assert.equal(normalizeScannedBarcode(']E0012345678905'), '012345678905');
    assert.deepEqual(expandBarcodeLookupCandidates('012345678905'), ['012345678905', '0012345678905']);
    assert.deepEqual(expandBarcodeLookupCandidates('0012345678905'), ['0012345678905', '012345678905']);
    assert.deepEqual(expandBarcodeLookupCandidates('DRK-001'), ['drk-001']);

    // Rapid HID scanner burst ending in Enter (~15ms/char)
    const wedge = createHidWedgeBuffer({ maxInterKeyMs: 80, minLength: 4 });
    let t = 1000;
    for (const ch of '8850999320015') {
      assert.equal(wedge.feed(ch, t).action, 'buffered');
      t += 15;
    }
    assert.deepEqual(wedge.feed('Enter', t + 10), { action: 'scan', code: '8850999320015' });

    // Rapid HID scanner burst ending in Tab
    t = 2000;
    for (const ch of 'SKU-99') {
      wedge.feed(ch, t);
      t += 20;
    }
    assert.deepEqual(wedge.feed('Tab', t + 10), { action: 'scan', code: 'SKU-99' });

    // Slow human typing (> 80ms/char) must NOT trigger a scan
    t = 3000;
    for (const ch of '8850999320015') {
      wedge.feed(ch, t);
      t += 150;
    }
    assert.equal(wedge.feed('Enter', t + 20).action, 'ignore');

    // Too-short rapid burst (< 4 chars) must NOT trigger a scan
    assert.equal(wedge.feed('A', 4000).action, 'buffered');
    assert.equal(wedge.feed('B', 4015).action, 'buffered');
    assert.equal(wedge.feed('Enter', 4030).action, 'ignore');
  });

  it('builds exact thermal @page CSS for 58mm, 80mm, 50x30mm/40x30mm label rolls, and allows /api/health publicly', () => {
    const html58 = buildPrintDocumentHtml('<div>Receipt</div>', { title: 'Test <58>', paperSize: '58mm' });
    assert.match(html58, /@page\s*\{\s*size:\s*58mm auto;\s*margin:\s*0mm 1\.5mm;/);
    assert.match(html58, /max-width:\s*48mm;/);
    assert.match(html58, /<title>Test &lt;58&gt;<\/title>/);
    assert.match(html58, /shape-rendering:\s*crispEdges;/);

    const html80 = buildPrintDocumentHtml('<div>Receipt</div>', { title: 'Test 80', paperSize: '80mm' });
    assert.match(html80, /@page\s*\{\s*size:\s*80mm auto;\s*margin:\s*0mm 2mm;/);
    assert.match(html80, /max-width:\s*72mm;/);

    const htmlLabel50 = buildPrintDocumentHtml('<div class="barcode-sticker">L</div>', {
      title: 'Labels',
      paperSize: 'label-50x30',
    });
    assert.match(htmlLabel50, /size:\s*50mm 30mm;\s*margin:\s*0mm;/);
    assert.match(htmlLabel50, /page-break-after:\s*always;/);

    const htmlLabel40 = buildPrintDocumentHtml('<div class="barcode-sticker">L</div>', {
      title: 'Labels',
      paperSize: 'label-40x30',
    });
    assert.match(htmlLabel40, /size:\s*40mm 30mm;\s*margin:\s*0mm;/);

    assert.equal(isPublicPath('/api/health'), true);
  });

  it('evaluates per-user & per-branch recurring add-on quotas, pricing, stacking, and Zod validation', () => {
    const now = new Date('2026-12-06T00:00:00.000Z');
    const in15d = new Date('2026-12-21T00:00:00.000Z');
    const expired2dAgo = new Date('2026-12-04T00:00:00.000Z');
    const expired10dAgo = new Date('2026-11-26T00:00:00.000Z');

    // Paid-plan gate: FREE plan never gets active add-on slots
    assert.deepEqual(
      computeActiveAddonSlots({
        effectivePlanCode: 'FREE',
        extraProductSlots: 100,
        extraProductSlotsEndsAt: in15d,
        extraUserSlots: 3,
        extraUserSlotsEndsAt: in15d,
        extraBranchSlots: 2,
        extraBranchSlotsEndsAt: in15d,
        gracePeriodDays: 3,
        now,
      }),
      { activeExtraProductSlots: 0, activeExtraUserSlots: 0, activeExtraBranchSlots: 0 }
    );

    // PRO plan honors active & grace-window slots and drops expired slots past grace
    const effective = computeEffectiveStoreQuotas({
      baseQuotas: {
        maxProducts: 300,
        maxUsers: 1,
        maxMonthlySales: -1,
        maxStores: 1,
        reportHistoryDays: -1,
      },
      effectivePlanCode: 'PRO',
      extraProductSlots: 100,
      extraProductSlotsEndsAt: in15d,
      extraUserSlots: 2,
      extraUserSlotsEndsAt: expired2dAgo, // within 3-day grace
      extraBranchSlots: 1,
      extraBranchSlotsEndsAt: expired10dAgo, // past 3-day grace
      gracePeriodDays: 3,
      now,
    });
    assert.equal(effective.activeExtraProductSlots, 100);
    assert.equal(effective.activeExtraUserSlots, 2);
    assert.equal(effective.activeExtraBranchSlots, 0);
    assert.equal(effective.quotas.maxProducts, 400);
    assert.equal(effective.quotas.maxUsers, 3);
    assert.equal(effective.quotas.maxStores, 1);

    // Billing calculator for bundled PLAN_UPGRADE & standalone ADDON
    const addonPricing = {
      extraProductPackSize: 50,
      extraProductMonthlyMmk: 5000,
      extraProductYearlyMmk: 50000,
      extraUserMonthlyMmk: 5000,
      extraUserYearlyMmk: 50000,
      extraBranchMonthlyMmk: 15000,
      extraBranchYearlyMmk: 150000,
    };
    assert.deepEqual(
      calculateBillingRequestAmount({
        requestType: 'PLAN_UPGRADE',
        billingCycle: 'MONTHLY',
        planMonthlyMmk: 30000,
        planYearlyMmk: 300000,
        addonPricing,
        extraProductQty: 2,
        extraUserQty: 2,
        extraBranchQty: 1,
      }),
      {
        basePlanMmk: 30000,
        extraProductsMmk: 10000,
        extraUsersMmk: 10000,
        extraBranchesMmk: 15000,
        totalMmk: 65000,
      }
    );
    assert.deepEqual(
      calculateBillingRequestAmount({
        requestType: 'ADDON',
        billingCycle: 'YEARLY',
        planMonthlyMmk: 30000,
        planYearlyMmk: 300000,
        addonPricing,
        extraProductQty: 1,
        extraUserQty: 3,
        extraBranchQty: 1,
      }),
      {
        basePlanMmk: 0,
        extraProductsMmk: 50000,
        extraUsersMmk: 150000,
        extraBranchesMmk: 150000,
        totalMmk: 350000,
      }
    );

    // Slot stacking vs plan-sync renewal
    const stacked = computeNextAddonSlots({
      existingSlots: 2,
      existingEndsAt: in15d,
      purchasedQty: 1,
      durationDays: 30,
      mode: 'STACK',
      now,
    });
    assert.equal(stacked.slots, 3);
    assert.equal(stacked.endsAt?.toISOString(), new Date(now.getTime() + 30 * 86_400_000).toISOString());

    const synced = computeNextAddonSlots({
      existingSlots: 2,
      existingEndsAt: in15d,
      purchasedQty: 2,
      durationDays: 30,
      mode: 'SYNC_WITH_PLAN',
      planPeriodEnd: new Date(now.getTime() + 45 * 86_400_000),
      now,
    });
    assert.equal(synced.slots, 2); // Renewal does not double active slots
    assert.equal(synced.endsAt?.toISOString(), new Date(now.getTime() + 45 * 86_400_000).toISOString());

    // Dynamic yearly savings months
    assert.equal(computeYearlySavedMonths(25000, 250000), 2);
    assert.equal(computeYearlySavedMonths(25000, 200000), 4);

    // Schema validation for ADDON requests
    assert.equal(
      submitSubscriptionRequestSchema.safeParse({
        requestType: 'ADDON',
        targetPlanCode: 'PRO',
        billingCycle: 'MONTHLY',
        extraUserQty: 0,
        extraBranchQty: 0,
        paymentProvider: 'KBZPAY',
        transactionRef: 'REF12345',
      }).success,
      false
    );
    assert.equal(
      submitSubscriptionRequestSchema.safeParse({
        requestType: 'ADDON',
        targetPlanCode: 'PRO',
        billingCycle: 'MONTHLY',
        extraUserQty: 2,
        extraBranchQty: 0,
        paymentProvider: 'KBZPAY',
        transactionRef: 'REF12345',
      }).success,
      true
    );

    // Curated theme accent presets validation, PWA meta theme-color & Zustand store update
    assert.equal(THEME_ACCENTS.length, 6);
    assert.equal(isValidThemeAccent('emerald'), true);
    assert.equal(isValidThemeAccent('neon-pink'), false);
    assert.equal(getThemeMetaColor('emerald', 'light'), '#059669');
    assert.equal(getThemeMetaColor('emerald', 'dark'), '#065F46');
    assert.equal(getThemePrimaryHex('blue', 'dark'), '#3B82F6');
    useAppStore.getState().setAccent('blue');
    assert.equal(useAppStore.getState().accent, 'blue');
    useAppStore.getState().setAccent('amber');
    assert.equal(useAppStore.getState().accent, 'amber');

    // Store owner feedback & admin reply Zod validation
    assert.equal(
      createStoreFeedbackSchema.safeParse({
        category: 'FEATURE_REQUEST',
        rating: 5,
        subject: 'Add Viber receipt share',
        message: 'Please add one-click Viber receipt sharing after POS checkout.',
        contactPhone: '09-123456789',
      }).success,
      true
    );
    assert.equal(
      createStoreFeedbackSchema.safeParse({
        category: 'SUGGESTION',
        subject: 'Hi',
        message: 'Too short',
      }).success,
      false
    );
    assert.equal(
      replyStoreFeedbackSchema.safeParse({
        status: 'PLANNED',
        adminReply: 'Great suggestion — planned for our next release!',
      }).success,
      true
    );
  });
});
