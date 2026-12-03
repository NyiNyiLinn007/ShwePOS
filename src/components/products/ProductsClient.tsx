'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useI18n } from '@/lib/i18n';
import { Plus } from '@/components/ui/Icons';
import { ProductsTable } from '@/components/products/ProductsTable';
import { ProductsModals } from '@/components/products/ProductsModals';
import {
  useProductActions,
  type ProductItem,
  type ProductCategoryOption,
} from '@/components/products/useProductActions';

const ITEMS_PER_PAGE = 10;

interface ProductsClientProps {
  initialProducts: ProductItem[];
  categories: ProductCategoryOption[];
  userRole?: string;
  canEdit?: boolean;
  canDelete?: boolean;
  canViewCost?: boolean;
  canUseMultiUnit?: boolean;
}

function getPageNumbers(safePage: number, totalPages: number): (number | '...')[] {
  const pages: (number | '...')[] = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    pages.push(1);
    if (safePage > 3) pages.push('...');
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (safePage < totalPages - 2) pages.push('...');
    pages.push(totalPages);
  }
  return pages;
}

export function ProductsClient({
  initialProducts,
  categories,
  userRole = 'ADMIN',
  canEdit = true,
  canDelete,
  canViewCost = true,
  canUseMultiUnit = true,
}: ProductsClientProps) {
  const allowDelete = canDelete ?? userRole === 'ADMIN';
  const { language, t } = useI18n();

  const [products, setProducts] = useState<ProductItem[]>(initialProducts);
  useEffect(() => {
    setProducts(initialProducts);
  }, [initialProducts]);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [labelTarget, setLabelTarget] = useState<ProductItem | null>(null);
  const [imagePreviewTarget, setImagePreviewTarget] = useState<ProductItem | null>(null);

  const actions = useProductActions({ canViewCost, setProducts });

  const filteredProducts = useMemo(() => {
    let result = products;

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.nameMm && p.nameMm.includes(search)) ||
          p.sku.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.toLowerCase().includes(q)) ||
          Boolean(
            p.productUnits?.some(
              (u) =>
                u.unitName.toLowerCase().includes(q) ||
                (u.barcode && u.barcode.toLowerCase().includes(q))
            )
          )
      );
    }

    if (categoryFilter) {
      result = result.filter((p) => p.categoryId === categoryFilter);
    }

    return result;
  }, [products, search, categoryFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedProducts = filteredProducts.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE
  );

  const handleSearchChange = useCallback((value: string) => {
    setSearch(value);
    setCurrentPage(1);
  }, []);

  const handleCategoryFilterChange = useCallback((value: string) => {
    setCategoryFilter(value);
    setCurrentPage(1);
  }, []);

  return (
    <>
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">{t('Products', 'ကုန်ပစ္စည်းများ')}</h1>
          <p className="page-subtitle mm-text">{t('Product Management', 'ကုန်ပစ္စည်းစီမံခန့်ခွဲမှု')}</p>
        </div>
        <div className="page-actions">
          {canEdit && (
            <button
              className="btn btn-primary"
              onClick={actions.openAddModal}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Plus size={16} strokeWidth={2} />
              {t('Add Product', 'ကုန်ပစ္စည်းထည့်ရန်')}
            </button>
          )}
        </div>
      </div>

      <div className="page-body">
        <div
          className="flex gap-md"
          style={{ marginBottom: 'var(--space-lg)', flexWrap: 'wrap' }}
        >
          <div style={{ flex: '1 1 300px', maxWidth: 400 }}>
            <input
              type="text"
              className="input input-search"
              placeholder={t(
                'Search by name, SKU, barcode...',
                'အမည်၊ SKU၊ ဘားကုဒ်ဖြင့် ရှာပါ...'
              )}
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
            />
          </div>
          <div style={{ minWidth: 200 }}>
            <select
              className="input"
              value={categoryFilter}
              onChange={(e) => handleCategoryFilterChange(e.target.value)}
            >
              <option value="">{t('All Categories', 'အမျိုးအစားအားလုံး')}</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {language === 'mm' && cat.nameMm ? cat.nameMm : cat.name}
                </option>
              ))}
            </select>
          </div>
          <div
            style={{
              fontSize: 'var(--text-sm)',
              color: 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            {filteredProducts.length} {t('product', 'ခု')}
            {language !== 'mm' && filteredProducts.length !== 1 ? 's' : ''}
          </div>
        </div>

        <ProductsTable
          paginatedProducts={paginatedProducts}
          filteredCount={filteredProducts.length}
          hasActiveFilters={Boolean(search || categoryFilter)}
          canEdit={canEdit}
          allowDelete={allowDelete}
          canViewCost={canViewCost}
          onAddProduct={actions.openAddModal}
          onEditProduct={actions.openEditModal}
          onDeleteProduct={actions.setDeleteTarget}
          onPrintLabel={setLabelTarget}
          onPreviewImage={setImagePreviewTarget}
        />

        {filteredProducts.length > 0 && totalPages > 1 && (
          <div className="pagination">
            <button
              className="pagination-btn"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage(safePage - 1)}
            >
              ‹
            </button>
            {getPageNumbers(safePage, totalPages).map((p, i) =>
              p === '...' ? (
                <span
                  key={`dots-${i}`}
                  style={{
                    padding: '0 4px',
                    color: 'var(--text-muted)',
                    fontSize: 'var(--text-sm)',
                  }}
                >
                  …
                </span>
              ) : (
                <button
                  key={p}
                  className={`pagination-btn ${safePage === p ? 'active' : ''}`}
                  onClick={() => setCurrentPage(p)}
                >
                  {p}
                </button>
              )
            )}
            <button
              className="pagination-btn"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage(safePage + 1)}
            >
              ›
            </button>
          </div>
        )}
      </div>

      <ProductsModals
        showModal={actions.showModal}
        editingProduct={actions.editingProduct}
        allowDelete={allowDelete}
        canViewCost={canViewCost}
        canUseMultiUnit={canUseMultiUnit}
        formData={actions.formData}
        formErrors={actions.formErrors}
        categories={categories}
        saving={actions.saving}
        deleteTarget={actions.deleteTarget}
        deleting={actions.deleting}
        labelTarget={labelTarget}
        imagePreviewTarget={imagePreviewTarget}
        onFormChange={actions.handleFormChange}
        onSave={actions.handleSave}
        onCloseForm={actions.closeModal}
        onCloseDelete={() => actions.setDeleteTarget(null)}
        onConfirmDelete={actions.handleDelete}
        onCloseLabel={() => setLabelTarget(null)}
        onCloseImagePreview={() => setImagePreviewTarget(null)}
      />
    </>
  );
}
