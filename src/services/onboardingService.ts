import prisma from '@/lib/prisma';
import { ApiError, type AuthUser } from '@/lib/apiAuth';
import { toNumber } from '@/lib/number';
import { assertStoreQuota } from '@/lib/plans';
import { logAudit } from '@/services/auditService';

const DEMO_CATEGORIES = [
  { slug: 'demo-beverages', name: 'Beverages', nameMm: 'အချိုရည်နှင့် ရေသန့်' },
  { slug: 'demo-snacks', name: 'Snacks & Noodles', nameMm: 'မုန့်နှင့် ခေါက်ဆွဲ' },
  { slug: 'demo-household', name: 'Household & Care', nameMm: 'အိမ်သုံးပစ္စည်းများ' },
] as const;

const DEMO_PRODUCTS = [
  { sku: 'DEMO-BEV-01', categorySlug: 'demo-beverages', name: 'Drinking Water 1L', nameMm: 'သောက်ရေသန့် ၁ လီတာ', costPrice: 350, sellingPrice: 500, stockQuantity: 60, lowStockThreshold: 12, unit: 'bottle' },
  { sku: 'DEMO-BEV-02', categorySlug: 'demo-beverages', name: 'Myanmar Coffee 3-in-1 (Pack)', nameMm: 'ကော်ဖီမစ် 3-in-1 ထုပ်', costPrice: 2800, sellingPrice: 3500, stockQuantity: 40, lowStockThreshold: 10, unit: 'pack' },
  { sku: 'DEMO-BEV-03', categorySlug: 'demo-beverages', name: 'Energy Drink 250ml', nameMm: 'အားဖြည့်အချိုရည် ၂၅၀ မီလီ', costPrice: 900, sellingPrice: 1200, stockQuantity: 48, lowStockThreshold: 10, unit: 'bottle' },
  { sku: 'DEMO-SNK-01', categorySlug: 'demo-snacks', name: 'Instant Noodle Pack', nameMm: 'ခေါက်ဆွဲခြောက်ထုပ်', costPrice: 450, sellingPrice: 650, stockQuantity: 80, lowStockThreshold: 15, unit: 'pack' },
  { sku: 'DEMO-SNK-02', categorySlug: 'demo-snacks', name: 'Potato Chips Original', nameMm: 'အာလူးကြော်', costPrice: 1100, sellingPrice: 1500, stockQuantity: 35, lowStockThreshold: 8, unit: 'pack' },
  { sku: 'DEMO-SNK-03', categorySlug: 'demo-snacks', name: 'Sweetened Condensed Milk', nameMm: 'နို့ဆီဘူး', costPrice: 2100, sellingPrice: 2600, stockQuantity: 30, lowStockThreshold: 8, unit: 'pcs' },
  { sku: 'DEMO-SNK-04', categorySlug: 'demo-snacks', name: 'Cooking Oil 1 Liter', nameMm: 'စားအုန်းဆီ / ဟင်းချက်ဆီ ၁ လီတာ', costPrice: 5200, sellingPrice: 6200, stockQuantity: 24, lowStockThreshold: 6, unit: 'bottle' },
  { sku: 'DEMO-HSH-01', categorySlug: 'demo-household', name: 'Bath Soap Bar', nameMm: 'ရေချိုးဆပ်ပြာခဲ', costPrice: 950, sellingPrice: 1300, stockQuantity: 45, lowStockThreshold: 10, unit: 'pcs' },
  { sku: 'DEMO-HSH-02', categorySlug: 'demo-household', name: 'Laundry Detergent 500g', nameMm: 'အဝတ်လျှော်ဆပ်ပြာမှုန့် ၅၀၀ ဂရမ်', costPrice: 2200, sellingPrice: 2800, stockQuantity: 28, lowStockThreshold: 6, unit: 'pack' },
  { sku: 'DEMO-HSH-03', categorySlug: 'demo-household', name: 'Tissue Box Soft Pack', nameMm: 'တစ်ရှူးဘူး', costPrice: 1300, sellingPrice: 1800, stockQuantity: 32, lowStockThreshold: 8, unit: 'box' },
] as const;

const DEMO_CUSTOMERS = [
  { name: 'Daw Mya (Sample Regular)', phone: '09900000001', address: 'Yangon (Sample)' },
  { name: 'U Kyaw (Sample Wholesale)', phone: '09900000002', address: 'Mandalay (Sample)' },
] as const;

export async function loadSampleDemoData(user: AuthUser) {
  if (!user.store.isOwner) {
    throw new ApiError('Only the store owner can load sample data', 403);
  }

  return prisma.$transaction(async (tx) => {
    // Enforce active product quota atomically before seeding or reactivating demo products (H-14, C-7)
    const demoSkus = DEMO_PRODUCTS.map((p) => p.sku);
    const existingDemoProducts = await tx.product.findMany({
      where: { storeId: user.storeId, sku: { in: demoSkus } },
      select: { id: true, sku: true, isActive: true },
    });
    const existingBySku = new Map(existingDemoProducts.map((p) => [p.sku, p]));
    const neededActiveSlots = DEMO_PRODUCTS.filter((p) => {
      const existing = existingBySku.get(p.sku);
      return !existing || !existing.isActive;
    }).length;
    if (neededActiveSlots > 0) {
      await assertStoreQuota({
        storeId: user.storeId,
        planQuotas: user.store.planQuotas,
        quota: 'products',
        tx,
        lockStore: true,
        additionalCount: neededActiveSlots,
      });
    }

    const categoryIdBySlug = new Map<string, string>();
    let categoriesCreated = 0;

    for (const cat of DEMO_CATEGORIES) {
      const existing = await tx.category.findUnique({
        where: { storeId_slug: { storeId: user.storeId, slug: cat.slug } },
        select: { id: true, isActive: true },
      });
      if (existing) {
        if (!existing.isActive) {
          await tx.category.update({
            where: { id: existing.id },
            data: { isActive: true },
          });
        }
        categoryIdBySlug.set(cat.slug, existing.id);
      } else {
        const created = await tx.category.create({
          data: {
            storeId: user.storeId,
            slug: cat.slug,
            name: cat.name,
            nameMm: cat.nameMm,
            isActive: true,
          },
        });
        categoryIdBySlug.set(cat.slug, created.id);
        categoriesCreated += 1;
      }
    }

    let productsCreated = 0;
    for (const prod of DEMO_PRODUCTS) {
      const existing = existingBySku.get(prod.sku);
      if (!existing) {
        const created = await tx.product.create({
          data: {
            storeId: user.storeId,
            sku: prod.sku,
            name: prod.name,
            nameMm: prod.nameMm,
            categoryId: categoryIdBySlug.get(prod.categorySlug)!,
            costPrice: prod.costPrice,
            sellingPrice: prod.sellingPrice,
            stockQuantity: prod.stockQuantity,
            lowStockThreshold: prod.lowStockThreshold,
            unit: prod.unit,
            isActive: true,
          },
        });
        await tx.stockMovement.create({
          data: {
            storeId: user.storeId,
            productId: created.id,
            userId: user.id,
            quantity: prod.stockQuantity,
            type: 'IN',
            reason: 'Sample demo data seed',
            previousStock: 0,
            newStock: prod.stockQuantity,
          },
        });
        productsCreated += 1;
      } else if (!existing.isActive) {
        await tx.product.update({
          where: { id: existing.id },
          data: { isActive: true },
        });
        productsCreated += 1;
      }
    }

    let customersCreated = 0;
    for (const cust of DEMO_CUSTOMERS) {
      const existing = await tx.customer.findUnique({
        where: { storeId_phone: { storeId: user.storeId, phone: cust.phone } },
        select: { id: true },
      });
      if (!existing) {
        await tx.customer.create({
          data: {
            storeId: user.storeId,
            name: cust.name,
            phone: cust.phone,
            address: cust.address,
          },
        });
        customersCreated += 1;
      }
    }

    await tx.store.update({
      where: { id: user.storeId },
      data: { hasDemoData: true },
    });

    await logAudit(
      {
        storeId: user.storeId,
        userId: user.id,
        action: 'DEMO_DATA_LOADED',
        entityType: 'STORE',
        entityId: user.storeId,
        summary: `Loaded sample Myanmar retail data (${categoriesCreated} categories, ${productsCreated} products, ${customersCreated} customers)`,
      },
      tx
    );

    return { categoriesCreated, productsCreated, customersCreated };
  });
}

export async function clearSampleDemoData(user: AuthUser) {
  if (!user.store.isOwner) {
    throw new ApiError('Only the store owner can clear sample data', 403);
  }

  return prisma.$transaction(async (tx) => {
    const demoSkus = DEMO_PRODUCTS.map((p) => p.sku);
    const demoSlugs = DEMO_CATEGORIES.map((c) => c.slug);

    const [demoProducts, existingDemoCats] = await Promise.all([
      tx.product.findMany({
        where: { storeId: user.storeId, sku: { in: demoSkus } },
        select: {
          id: true,
          _count: {
            select: {
              saleItems: true,
              purchaseItems: true,
              quotationItems: true,
              stocktakeItems: true,
            },
          },
        },
      }),
      tx.category.findMany({
        where: { storeId: user.storeId, slug: { in: demoSlugs } },
        select: { id: true },
      }),
    ]);

    // CRITICAL (C-7): Deactivate any Promotion referencing demo products or demo categories BEFORE
    // deleting them, preventing PostgreSQL ON DELETE SET NULL from turning them into store-wide promos!
    const demoProductIds = demoProducts.map((p) => p.id);
    const demoCategoryIds = existingDemoCats.map((c) => c.id);
    const promoOrClauses: Array<{ productId?: { in: string[] }; categoryId?: { in: string[] } }> = [];
    if (demoProductIds.length > 0) promoOrClauses.push({ productId: { in: demoProductIds } });
    if (demoCategoryIds.length > 0) promoOrClauses.push({ categoryId: { in: demoCategoryIds } });
    if (promoOrClauses.length > 0) {
      await tx.promotion.updateMany({
        where: {
          storeId: user.storeId,
          isActive: true,
          OR: promoOrClauses,
        },
        data: { isActive: false },
      });
    }

    let deletedProducts = 0;
    let deactivatedProducts = 0;

    for (const p of demoProducts) {
      const hasHistory =
        p._count.saleItems > 0 ||
        p._count.purchaseItems > 0 ||
        p._count.quotationItems > 0 ||
        p._count.stocktakeItems > 0;

      if (hasHistory) {
        await tx.product.update({ where: { id: p.id }, data: { isActive: false } });
        deactivatedProducts += 1;
      } else {
        await tx.stockMovement.deleteMany({ where: { storeId: user.storeId, productId: p.id } });
        await tx.product.delete({ where: { id: p.id } });
        deletedProducts += 1;
      }
    }

    // Remove empty demo categories
    const demoCats = await tx.category.findMany({
      where: { storeId: user.storeId, slug: { in: demoSlugs } },
      select: { id: true, _count: { select: { products: true } } },
    });
    let deletedCategories = 0;
    for (const c of demoCats) {
      if (c._count.products === 0) {
        await tx.category.delete({ where: { id: c.id } });
        deletedCategories += 1;
      }
    }

    // Remove untouched demo customers (preserving any customer with sales, payments, quotes, credit, or loyalty)
    const demoPhones = DEMO_CUSTOMERS.map((c) => c.phone);
    const demoCusts = await tx.customer.findMany({
      where: { storeId: user.storeId, phone: { in: demoPhones } },
      select: {
        id: true,
        creditBalance: true,
        loyaltyPoints: true,
        _count: { select: { sales: true, salePayments: true, quotations: true } },
      },
    });
    let deletedCustomers = 0;
    for (const c of demoCusts) {
      if (
        c._count.sales === 0 &&
        c._count.salePayments === 0 &&
        c._count.quotations === 0 &&
        toNumber(c.creditBalance) === 0 &&
        c.loyaltyPoints === 0
      ) {
        await tx.customer.delete({ where: { id: c.id } });
        deletedCustomers += 1;
      }
    }

    await tx.store.update({
      where: { id: user.storeId },
      data: { hasDemoData: false },
    });

    await logAudit(
      {
        storeId: user.storeId,
        userId: user.id,
        action: 'DEMO_DATA_CLEARED',
        entityType: 'STORE',
        entityId: user.storeId,
        summary: `Cleared sample demo data (${deletedProducts} deleted, ${deactivatedProducts} archived products)`,
      },
      tx
    );

    return {
      deletedProducts,
      deactivatedProducts,
      deletedCategories,
      deletedCustomers,
    };
  });
}
