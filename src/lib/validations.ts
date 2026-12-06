/**
 * Zod validation schemas for all API routes.
 */
import { z } from 'zod';
import { EXPENSE_CATEGORY_VALUES } from '@/lib/constants';

const moneySchema = z.number().finite().min(0).max(1_000_000_000_000);
const quantitySchema = z.number().finite().min(0).max(1_000_000_000);
const positiveQuantitySchema = z
  .number()
  .finite()
  .min(0.001, 'Quantity must be at least 0.001')
  .max(1_000_000_000);
const dateStringSchema = z.string().max(40).refine(
  (value) => !Number.isNaN(Date.parse(value)),
  'Date must be a valid ISO/date string'
);

export const SAFE_RASTER_DATA_URL_REGEX = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

export function isSafeImageUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (SAFE_RASTER_DATA_URL_REGEX.test(trimmed)) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return true;
    if (parsed.protocol === 'http:') {
      if (process.env.NODE_ENV !== 'production') return true;
      return (
        parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1' ||
        parsed.hostname === '[::1]'
      );
    }
    return false;
  } catch {
    return false;
  }
}

const safeImageUrlSchema = z
  .string()
  .max(500000)
  .refine(isSafeImageUrl, 'Image must be an http(s) URL, relative path, or PNG/JPEG/WebP/GIF image');

// ---- Shared Enums ----

export const PaymentMethodEnum = z.enum(['CASH', 'CARD', 'MOBILE_BANKING', 'CREDIT', 'SPLIT']);
export const SinglePaymentMethodEnum = z.enum(['CASH', 'CARD', 'MOBILE_BANKING', 'CREDIT']);
export const SaleStatusEnum = z.enum(['COMPLETED', 'PARTIALLY_REFUNDED', 'REFUNDED', 'VOIDED']);
export const MovementTypeEnum = z.enum(['IN', 'OUT', 'ADJUSTMENT', 'RETURN']);
export const UserRoleEnum = z.enum(['ADMIN', 'MANAGER', 'CASHIER']);
export const ProductUnitEnum = z.enum(['pcs', 'kg', 'g', 'liter', 'ml', 'pack', 'box', 'bottle', 'dozen', 'set']);

// ---- Category Schemas ----

const baseCategorySchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(100),
  nameMm: z.string().trim().max(100).optional().nullable(),
  description: z.string().trim().max(500).optional().nullable(),
  slug: z.string().trim().min(1, 'Slug is required').max(100),
  isActive: z.boolean().optional(),
});

export const createCategorySchema = baseCategorySchema.extend({
  isActive: z.boolean().optional().default(true),
});

export const updateCategorySchema = baseCategorySchema.partial();

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

// ---- Product Schemas ----

export const productUnitInputSchema = z.object({
  id: z.string().optional(),
  unitName: z.string().trim().min(1, 'Unit name is required').max(30),
  nameMm: z.string().trim().max(50).optional().nullable(),
  conversionFactor: positiveQuantitySchema,
  sellingPrice: moneySchema.positive('Unit selling price must be greater than zero'),
  barcode: z.string().trim().max(50).optional().nullable(),
});

const baseProductSchema = z.object({
  name: z.string().trim().min(1, 'Product name is required').max(200),
  nameMm: z.string().trim().max(200).optional().nullable(),
  sku: z.string().trim().min(1, 'SKU is required').max(50),
  barcode: z.string().trim().max(50).optional().nullable(),
  categoryId: z.string().trim().min(1, 'Category is required'),
  costPrice: moneySchema,
  sellingPrice: moneySchema,
  stockQuantity: quantitySchema,
  lowStockThreshold: quantitySchema,
  unit: ProductUnitEnum,
  imageUrl: safeImageUrlSchema.optional().nullable(),
  batchNumber: z.string().trim().max(100).optional().nullable(),
  expiryDate: dateStringSchema.optional().nullable(),
  isActive: z.boolean().optional(),
  productUnits: z.array(productUnitInputSchema).max(10).optional(),
});

export const createProductSchema = baseProductSchema.extend({
  costPrice: moneySchema.default(0),
  sellingPrice: moneySchema.default(0),
  stockQuantity: quantitySchema.default(0),
  lowStockThreshold: quantitySchema.default(10),
  unit: ProductUnitEnum.default('pcs'),
  isActive: z.boolean().optional().default(true),
});

export const updateProductSchema = baseProductSchema.omit({ stockQuantity: true }).partial();

export type ProductUnitInput = z.infer<typeof productUnitInputSchema>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;

// ---- Sale Schemas ----

export const saleItemInputSchema = z.object({
  productId: z.string().min(1, 'Product ID is required'),
  quantity: positiveQuantitySchema,
  discount: moneySchema.default(0),
  unitPrice: moneySchema.optional(),
  productUnitId: z.string().optional().nullable(),
});

export const salePaymentLegSchema = z.object({
  method: SinglePaymentMethodEnum,
  amount: moneySchema.positive('Payment leg amount must be positive'),
  reference: z.string().max(100).optional().nullable(),
});

export const createSaleSchema = z.object({
  items: z
    .array(saleItemInputSchema)
    .min(1, 'Sale must have at least one item')
    .max(500, 'Cannot exceed 500 items per sale'),
  customerId: z.string().optional().nullable(),
  paymentMethod: PaymentMethodEnum,
  paidAmount: moneySchema,
  payments: z.array(salePaymentLegSchema).max(10).optional(),
  pointsRedeemed: z.number().int().min(0).max(10_000_000).default(0),
  cartDiscount: moneySchema.default(0),
  promotionCode: z.string().max(50).optional().nullable(),
  skipAutoPromotions: z.boolean().optional().default(false),
  quotationId: z.string().max(100).optional().nullable(),
  expectedStoreId: z.string().min(1).max(100).optional().nullable(),
  expectedTotalAmount: moneySchema.optional(),
  offlineSoldAt: dateStringSchema.optional().nullable(),
  clientSaleId: z.string().uuid('Invalid idempotency key').optional(),
  paymentReference: z.string().max(100).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

export type CreateSaleInput = z.infer<typeof createSaleSchema>;

export const refundItemInputSchema = z.object({
  saleItemId: z.string().min(1),
  quantity: positiveQuantitySchema,
});

export const updateSaleStatusSchema = z.object({
  status: z.enum(['REFUNDED', 'VOIDED', 'PARTIALLY_REFUNDED']),
  reason: z.string().trim().min(1, 'Reason is required for refund/void').max(500),
  refundMethod: z.enum(['ORIGINAL', 'CASH', 'MOBILE_BANKING', 'CARD']).optional().default('ORIGINAL'),
  items: z
    .array(refundItemInputSchema)
    .max(500, 'Cannot exceed 500 items per refund')
    .optional(),
});

export type UpdateSaleStatusInput = z.infer<typeof updateSaleStatusSchema>;

// ---- Inventory / Stock Movement Schemas ----

export const inventoryMovementSchema = z.object({
  productId: z.string().trim().min(1, 'Product ID is required'),
  quantity: quantitySchema,
  type: MovementTypeEnum,
  reason: z.string().trim().min(1, 'Reason is required').max(500),
});

export type InventoryMovementInput = z.infer<typeof inventoryMovementSchema>;

// ---- Customer Schemas ----

export const createCustomerSchema = z.object({
  name: z.string().trim().min(1, 'Customer name is required').max(200),
  phone: z.string().trim().max(40).optional().nullable(),
  email: z.string().trim().email('Invalid email').max(200).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  creditLimit: moneySchema.optional().nullable(),
});

export const updateCustomerSchema = createCustomerSchema.partial();

export const repayCustomerDebtSchema = z.object({
  amount: moneySchema.positive('Repayment amount must be positive'),
  method: z.enum(['CASH', 'CARD', 'MOBILE_BANKING']),
  reference: z.string().trim().max(100).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;
export type RepayCustomerDebtInput = z.infer<typeof repayCustomerDebtSchema>;

// ---- Expense Schemas ----

export const createExpenseSchema = z.object({
  category: z.enum(EXPENSE_CATEGORY_VALUES),
  amount: moneySchema.positive('Amount must be positive'),
  description: z.string().trim().max(500).optional().nullable(),
  date: dateStringSchema.optional(),
  useCashDrawer: z.boolean().optional().default(false),
});

export const updateExpenseSchema = createExpenseSchema.omit({ useCashDrawer: true }).partial();

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;

// ---- Cashier Shift Schemas ----

export const openShiftSchema = z.object({
  openingCash: moneySchema,
  notes: z.string().trim().max(500).optional().nullable(),
});

export const closeShiftSchema = z.object({
  actualCash: moneySchema,
  notes: z.string().trim().max(500).optional().nullable(),
});

export const shiftCashMovementSchema = z.object({
  type: z.enum(['PAID_IN', 'PAID_OUT']),
  amount: moneySchema.positive('Amount must be greater than zero'),
  reason: z.string().trim().min(1, 'Reason is required').max(500),
});

export type OpenShiftInput = z.infer<typeof openShiftSchema>;
export type CloseShiftInput = z.infer<typeof closeShiftSchema>;
export type ShiftCashMovementInput = z.infer<typeof shiftCashMovementSchema>;

// ---- User Schemas ----

export const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must not exceed 72 characters')
  .refine(
    (value) => new TextEncoder().encode(value).length <= 72,
    'Password must not exceed 72 UTF-8 bytes'
  )
  .refine((value) => value.trim().length > 0, 'Password cannot be whitespace only')
  .regex(/[A-Za-z]/, 'Password must contain at least one letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

export const createUserSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  email: z.string().trim().email('Invalid email').max(200),
  password: strongPasswordSchema,
  role: UserRoleEnum.optional().default('CASHIER'),
  storeRoleId: z.string().trim().min(1).max(64).optional(),
  phone: z.string().trim().max(40).optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

export const updateUserSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  email: z.string().trim().email().max(200).optional(),
  password: strongPasswordSchema.optional(),
  role: UserRoleEnum.optional(),
  storeRoleId: z.string().trim().min(1).max(64).optional(),
  phone: z.string().trim().max(40).optional().nullable(),
  isActive: z.boolean().optional(),
});

// ---- Multi-Store & Custom StoreRole Schemas ----

export const createStoreSchema = z.object({
  name: z.string().trim().min(1, 'Store name is required').max(120),
  businessType: z.string().trim().min(1).max(60).optional().default('RETAIL'),
  phone: z.string().trim().max(40).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
});

export const switchStoreSchema = z.object({
  storeId: z.string().trim().min(1, 'Store ID is required').max(64),
});

const rolePermissionsInputSchema = z
  .object({
    modules: z.record(z.string(), z.unknown()).optional(),
    capabilities: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

export const createStoreRoleSchema = z.object({
  name: z.string().trim().min(1, 'Role name is required').max(60),
  description: z.string().trim().max(250).optional().nullable(),
  permissions: rolePermissionsInputSchema,
});

export const updateStoreRoleSchema = z.object({
  name: z.string().trim().min(1, 'Role name is required').max(60).optional(),
  description: z.string().trim().max(250).optional().nullable(),
  permissions: rolePermissionsInputSchema.optional(),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const loginCredentialsSchema = z.object({
  email: z.string().trim().email().max(200),
  password: z.string().min(1).max(256),
}).strict();

// ---- Settings Schema ----

export const updateSettingsSchema = z.object({
  businessName: z.string().trim().min(1).max(200).optional(),
  businessNameMm: z.string().trim().max(200).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  email: z.string().trim().email().max(200).optional().nullable(),
  taxRate: z.number().min(0).max(100).optional(),
  currencySymbol: z.string().trim().min(1, 'Currency symbol cannot be empty').max(10).optional(),
  logo: safeImageUrlSchema.optional().nullable(),
  receiptFooter: z.string().trim().max(500).optional().nullable(),
  loyaltyEnabled: z.boolean().optional(),
  loyaltyEarnRate: moneySchema.positive().optional(),
  loyaltyRedeemRate: moneySchema.positive().optional(),
  mobileBankingQrUrl: safeImageUrlSchema.optional().nullable(),
  mobileBankingName: z.string().trim().max(120).optional().nullable(),
});

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;

// ---- Supplier & Purchase Order Schemas ----

export const SupplierPaymentMethodEnum = z.enum(['CASH', 'BANK_TRANSFER', 'MOBILE_BANKING', 'CREDIT']);
export const SupplierRepaymentMethodEnum = z.enum(['CASH', 'BANK_TRANSFER', 'MOBILE_BANKING']);

const baseSupplierSchema = z.object({
  name: z.string().trim().min(1, 'Supplier name is required').max(200),
  contactPerson: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  email: z.string().trim().email('Invalid email').max(200).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  isActive: z.boolean().optional(),
});

export const createSupplierSchema = baseSupplierSchema.extend({
  isActive: z.boolean().optional().default(true),
});

export const updateSupplierSchema = baseSupplierSchema.partial();

export const repaySupplierDebtSchema = z.object({
  amount: moneySchema.positive('Repayment amount must be positive'),
  method: SupplierRepaymentMethodEnum,
  reference: z.string().max(100).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
  useCashDrawer: z.boolean().optional().default(false),
});

export const purchaseItemInputSchema = z.object({
  productId: z.string().min(1, 'Product is required'),
  quantity: positiveQuantitySchema,
  unitCost: moneySchema,
  batchNumber: z.string().max(100).optional().nullable(),
  expiryDate: dateStringSchema.optional().nullable(),
});

export const createPurchaseOrderSchema = z.object({
  supplierId: z.string().min(1, 'Supplier is required'),
  items: z
    .array(purchaseItemInputSchema)
    .min(1, 'At least one item is required')
    .max(500, 'Cannot exceed 500 items per purchase order'),
  discountAmount: moneySchema.default(0),
  paidAmount: moneySchema.optional(),
  paymentMethod: SupplierPaymentMethodEnum.default('CASH'),
  useCashDrawer: z.boolean().optional().default(false),
  notes: z.string().max(500).optional().nullable(),
});

export type CreateSupplierInput = z.infer<typeof createSupplierSchema>;
export type UpdateSupplierInput = z.infer<typeof updateSupplierSchema>;
export type RepaySupplierDebtInput = z.infer<typeof repaySupplierDebtSchema>;
export type CreatePurchaseOrderInput = z.infer<typeof createPurchaseOrderSchema>;

// ---- Stocktake Schemas ----

export const createStocktakeSchema = z.object({
  categoryId: z.string().optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

export const updateStocktakeItemsSchema = z.object({
  items: z
    .array(
      z.object({
        itemId: z.string().min(1),
        countedQty: quantitySchema.nullable(),
        notes: z.string().max(300).optional().nullable(),
      })
    )
    .min(1)
    .max(500),
  notes: z.string().max(500).optional().nullable(),
});

export const completeStocktakeSchema = z.object({
  applyUncountedAsZero: z.boolean().optional().default(false),
  notes: z.string().max(500).optional().nullable(),
});

export type CreateStocktakeInput = z.infer<typeof createStocktakeSchema>;
export type UpdateStocktakeItemsInput = z.infer<typeof updateStocktakeItemsSchema>;
export type CompleteStocktakeInput = z.infer<typeof completeStocktakeSchema>;

// ---- Promotion Schemas ----

export const PromotionTypeEnum = z.enum([
  'PERCENT_OFF',
  'FIXED_OFF',
  'BUY_X_GET_Y',
  'MIN_SPEND_PERCENT',
  'MIN_SPEND_FIXED',
]);

const basePromotionSchema = z.object({
  name: z.string().trim().min(1, 'Promotion name is required').max(150),
  nameMm: z.string().trim().max(150).optional().nullable(),
  code: z.string().trim().max(50).optional().nullable(),
  type: PromotionTypeEnum,
  discountValue: moneySchema,
  minSpend: moneySchema.optional().nullable(),
  buyQty: z.number().int().min(1).max(1000).optional().nullable(),
  getQty: z.number().int().min(1).max(1000).optional().nullable(),
  categoryId: z.string().optional().nullable(),
  productId: z.string().optional().nullable(),
  startDate: dateStringSchema,
  endDate: dateStringSchema,
  usageLimit: z.number().int().min(1).max(1_000_000).optional().nullable(),
  isActive: z.boolean().optional(),
});

export const createPromotionSchema = basePromotionSchema.extend({
  discountValue: moneySchema.default(0),
  isActive: z.boolean().optional().default(true),
});

export const updatePromotionSchema = basePromotionSchema.partial();

export type CreatePromotionInput = z.infer<typeof createPromotionSchema>;
export type UpdatePromotionInput = z.infer<typeof updatePromotionSchema>;

// ---- Quotation Schemas ----

export const QuotationStatusEnum = z.enum([
  'DRAFT',
  'SENT',
  'ACCEPTED',
  'CONVERTED',
  'EXPIRED',
  'CANCELLED',
]);

export const quotationItemInputSchema = z.object({
  productId: z.string().min(1, 'Product is required'),
  quantity: positiveQuantitySchema,
  unitName: z.string().max(50).optional().nullable(),
  unitFactor: positiveQuantitySchema.default(1),
  unitPrice: moneySchema,
  discount: moneySchema.default(0),
});

export const createQuotationSchema = z.object({
  customerId: z.string().optional().nullable(),
  customerName: z.string().max(200).optional().nullable(),
  customerPhone: z.string().max(40).optional().nullable(),
  items: z
    .array(quotationItemInputSchema)
    .min(1, 'At least one item is required')
    .max(500, 'Cannot exceed 500 items per quotation'),
  discountAmount: moneySchema.default(0),
  taxRate: z.number().min(0).max(100).optional(),
  validUntil: dateStringSchema,
  status: z.enum(['DRAFT', 'SENT', 'ACCEPTED']).optional().default('SENT'),
  notes: z.string().max(500).optional().nullable(),
});

export const updateQuotationSchema = z.object({
  validUntil: dateStringSchema.optional(),
  status: z.enum(['DRAFT', 'SENT', 'ACCEPTED', 'EXPIRED', 'CANCELLED']).optional(),
  notes: z.string().max(500).optional().nullable(),
});

export type CreateQuotationInput = z.infer<typeof createQuotationSchema>;
export type UpdateQuotationInput = z.infer<typeof updateQuotationSchema>;

// ---- Platform Super Admin Schemas ----

const quotaLimitSchema = z
  .number()
  .int()
  .refine((n) => n === -1 || (n >= 1 && n <= 10_000_000), {
    message: 'Quota must be -1 (Unlimited) or a positive integer',
  });

export const planFeatureFlagsSchema = z.object({
  creditLedger: z.boolean(),
  suppliersAndPurchases: z.boolean(),
  stocktake: z.boolean(),
  promotions: z.boolean(),
  quotations: z.boolean(),
  loyaltyPoints: z.boolean(),
  multiUnitPackaging: z.boolean(),
  advancedReports: z.boolean(),
  customRoles: z.boolean(),
  customerDisplay: z.boolean(),
  offlineQueue: z.boolean(),
  dataMigration: z.boolean(),
  auditLogs: z.boolean(),
});

export const updatePlanConfigSchema = z.object({
  nameEn: z.string().trim().min(1, 'English name is required').max(80),
  nameMm: z.string().trim().min(1, 'Myanmar name is required').max(120),
  descriptionEn: z.string().trim().max(300).optional().nullable(),
  descriptionMm: z.string().trim().max(400).optional().nullable(),
  badgeTextEn: z.string().trim().max(40).optional().nullable(),
  badgeTextMm: z.string().trim().max(60).optional().nullable(),
  monthlyPriceMmk: moneySchema,
  yearlyPriceMmk: moneySchema,
  sortOrder: z.number().int().min(0).max(100),
  isPublic: z.boolean(),
  isActive: z.boolean(),
  maxProducts: quotaLimitSchema,
  maxUsers: quotaLimitSchema,
  maxMonthlySales: quotaLimitSchema,
  maxStores: quotaLimitSchema,
  reportHistoryDays: quotaLimitSchema,
  features: planFeatureFlagsSchema,
});

export const updatePlatformConfigSchema = z.object({
  defaultTrialPlanCode: z.string().trim().min(1).max(30),
  defaultTrialDays: z.number().int().min(0).max(365),
  gracePeriodDays: z.number().int().min(0).max(90),
  extraProductPackSize: z.number().int().min(1).max(10000).default(50),
  extraProductMonthlyMmk: z.number().min(0).max(100_000_000).default(5000),
  extraProductYearlyMmk: z.number().min(0).max(1_000_000_000).default(50000),
  extraUserMonthlyMmk: z.number().min(0).max(100_000_000).default(5000),
  extraUserYearlyMmk: z.number().min(0).max(1_000_000_000).default(50000),
  extraBranchMonthlyMmk: z.number().min(0).max(100_000_000).default(15000),
  extraBranchYearlyMmk: z.number().min(0).max(1_000_000_000).default(150000),
  kbzPayName: z.string().trim().max(120).optional().nullable(),
  kbzPayPhone: z.string().trim().max(40).optional().nullable(),
  kbzPayQrImage: safeImageUrlSchema.optional().nullable(),
  wavePayName: z.string().trim().max(120).optional().nullable(),
  wavePayPhone: z.string().trim().max(40).optional().nullable(),
  wavePayQrImage: safeImageUrlSchema.optional().nullable(),
  bankTransferNotes: z.string().trim().max(1000).optional().nullable(),
  supportPhone: z.string().trim().max(40).optional().nullable(),
  supportViber: z.string().trim().max(60).optional().nullable(),
  supportEmail: z
    .string()
    .trim()
    .max(120)
    .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Invalid support email')
    .optional()
    .nullable(),
  allowSelfRegistration: z.boolean(),
  requireEmailVerification: z.boolean(),
  maintenanceMode: z.boolean(),
  announcementBannerEn: z.string().trim().max(300).optional().nullable(),
  announcementBannerMm: z.string().trim().max(400).optional().nullable(),
});

export const adminUpdateStoreSchema = z.object({
  planCode: z.string().trim().min(1).max(30).optional(),
  subscriptionStatus: z.enum(['TRIALING', 'ACTIVE', 'PAST_DUE', 'EXPIRED', 'SUSPENDED']).optional(),
  extendDays: z.number().int().min(1).max(3650).optional(),
  trialEndsAt: dateStringSchema.optional().nullable(),
  currentPeriodEnd: dateStringSchema.optional().nullable(),
  graceEndsAt: dateStringSchema.optional().nullable(),
  extraProductSlots: z.number().int().min(0).max(500_000).optional(),
  extraProductSlotsEndsAt: dateStringSchema.optional().nullable(),
  extraUserSlots: z.number().int().min(0).max(500).optional(),
  extraUserSlotsEndsAt: dateStringSchema.optional().nullable(),
  extraBranchSlots: z.number().int().min(0).max(200).optional(),
  extraBranchSlotsEndsAt: dateStringSchema.optional().nullable(),
  extendAddonDays: z.number().int().min(1).max(3650).optional(),
  isActive: z.boolean().optional(),
  suspendedReason: z.string().trim().max(300).optional().nullable(),
  verifyOwnerEmail: z.boolean().optional(),
  createGrantInvoice: z.boolean().optional(),
  note: z.string().trim().max(300).optional().nullable(),
});

export type UpdatePlanConfigInput = z.infer<typeof updatePlanConfigSchema>;
export type UpdatePlatformConfigInput = z.infer<typeof updatePlatformConfigSchema>;
export type AdminUpdateStoreInput = z.infer<typeof adminUpdateStoreSchema>;

// ---- Self-Service Registration, OTP & Password Reset Schemas ----

const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Verification code must be a 6-digit number');

export const BusinessTypeEnum = z.enum([
  'RETAIL',
  'MINIMART',
  'GROCERY',
  'PHARMACY',
  'WHOLESALE',
  'ELECTRONICS',
  'FASHION',
  'OTHER',
]);

export const registerAccountSchema = z.object({
  name: z.string().trim().min(2, 'Full name is required').max(100),
  email: z.string().trim().email('Please enter a valid email address').max(150),
  password: strongPasswordSchema,
  shopName: z.string().trim().min(2, 'Shop name is required').max(120),
  businessType: BusinessTypeEnum.optional().default('RETAIL'),
  phone: z.string().trim().max(40).optional().nullable(),
});

export const verifyEmailOtpSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').max(150),
  code: otpCodeSchema,
});

export const resendOtpSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').max(150),
  purpose: z.enum(['EMAIL_VERIFY', 'PASSWORD_RESET']).default('EMAIL_VERIFY'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').max(150),
});

export const resetPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').max(150),
  code: otpCodeSchema,
  newPassword: strongPasswordSchema,
});

export type RegisterAccountInput = z.infer<typeof registerAccountSchema>;

// ---- Billing, Payment Slips, Vouchers & Onboarding Schemas ----

const slipDataUrlSchema = z
  .string()
  .max(350_000, 'Payment slip image must not exceed 350 KB')
  .refine(
    (value) => !value.trim() || SAFE_RASTER_DATA_URL_REGEX.test(value.trim()),
    'Payment slip must be an uploaded PNG/JPEG/WebP/GIF image'
  );

export const submitSubscriptionRequestSchema = z
  .object({
    requestType: z.enum(['PLAN_UPGRADE', 'ADDON']).default('PLAN_UPGRADE'),
    targetPlanCode: z.string().trim().min(1, 'Plan is required').max(30),
    billingCycle: z.enum(['MONTHLY', 'YEARLY']),
    extraProductQty: z.coerce.number().int().min(0).max(200).default(0),
    extraUserQty: z.coerce.number().int().min(0).max(100).default(0),
    extraBranchQty: z.coerce.number().int().min(0).max(50).default(0),
    paymentProvider: z.enum(['KBZPAY', 'WAVEPAY', 'BANK_TRANSFER']),
    transactionRef: z
      .string()
      .trim()
      .min(4, 'Transaction reference must be at least 4 characters')
      .max(80),
    payerPhone: z.string().trim().max(40).optional().nullable(),
    slipImage: slipDataUrlSchema.optional().nullable(),
    notes: z.string().trim().max(400).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (
      data.requestType === 'ADDON' &&
      data.extraProductQty + data.extraUserQty + data.extraBranchQty < 1
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['extraProductQty'],
        message: 'Select at least 1 extra product pack, extra staff user, or extra store branch',
      });
    }
  });

export const redeemVoucherSchema = z.object({
  code: z
    .string()
    .trim()
    .min(4, 'Voucher code is required')
    .max(60),
});

export const reviewSubscriptionRequestSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT']),
  reviewNote: z.string().trim().max(400).optional().nullable(),
});

export const generateVouchersSchema = z.object({
  planCode: z.string().trim().min(1).max(30),
  durationDays: z.number().int().min(1).max(3650),
  quantity: z.number().int().min(1).max(50).default(1),
  maxUses: z.number().int().min(1).max(1000).default(1),
  expiresAt: dateStringSchema.optional().nullable(),
  batchLabel: z.string().trim().max(80).optional().nullable(),
  prefix: z.string().trim().max(12).optional().nullable(),
});

export const toggleVoucherSchema = z.object({
  isActive: z.boolean(),
});

export const completeOnboardingSchema = z.object({
  businessName: z.string().trim().min(1).max(120).optional(),
  businessNameMm: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  currencySymbol: z.string().trim().min(1).max(10).optional(),
});

export type SubmitSubscriptionRequestInput = z.infer<typeof submitSubscriptionRequestSchema>;
export type ReviewSubscriptionRequestInput = z.infer<typeof reviewSubscriptionRequestSchema>;
export type GenerateVouchersInput = z.infer<typeof generateVouchersSchema>;

// ---- Store Owner Software Feedback & Suggestions ----

export const FEEDBACK_CATEGORIES = [
  'SUGGESTION',
  'FEATURE_REQUEST',
  'BUG_REPORT',
  'BILLING_SUPPORT',
  'OTHER',
] as const;

export const FEEDBACK_STATUSES = [
  'NEW',
  'REVIEWED',
  'PLANNED',
  'RESOLVED',
  'CLOSED',
] as const;

export const createStoreFeedbackSchema = z.object({
  category: z.enum(FEEDBACK_CATEGORIES).default('SUGGESTION'),
  rating: z.coerce.number().int().min(1).max(5).optional().nullable(),
  subject: z.string().trim().min(3, 'Subject must be at least 3 characters').max(120),
  message: z.string().trim().min(10, 'Message must be at least 10 characters').max(2000),
  contactPhone: z.string().trim().max(40).optional().nullable(),
  screenshot: slipDataUrlSchema.optional().nullable(),
});

export const replyStoreFeedbackSchema = z.object({
  status: z.enum(FEEDBACK_STATUSES),
  adminReply: z.string().trim().max(2000).optional().nullable(),
});

export type CreateStoreFeedbackInput = z.infer<typeof createStoreFeedbackSchema>;
export type ReplyStoreFeedbackInput = z.infer<typeof replyStoreFeedbackSchema>;
