'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { formatCurrency, formatDate, formatQuantity, getExpiryInfo } from '@/lib/utils';
import {
  ProductMonogram,
  Plus,
  Package,
  AlertTriangle,
  Clock,
  Calendar,
  Barcode,
  Pencil,
  Trash2,
  Layers,
} from '@/components/ui/Icons';
import type { ProductItem } from '@/components/products/useProductActions';

interface ProductsTableProps {
  paginatedProducts: ProductItem[];
  filteredCount: number;
  hasActiveFilters: boolean;
  canEdit: boolean;
  allowDelete: boolean;
  canViewCost: boolean;
  onAddProduct: () => void;
  onEditProduct: (product: ProductItem) => void;
  onDeleteProduct: (product: ProductItem) => void;
  onPrintLabel: (product: ProductItem) => void;
  onPreviewImage: (product: ProductItem) => void;
}

export function ProductsTable({
  paginatedProducts,
  filteredCount,
  hasActiveFilters,
  canEdit,
  allowDelete,
  canViewCost,
  onAddProduct,
  onEditProduct,
  onDeleteProduct,
  onPrintLabel,
  onPreviewImage,
}: ProductsTableProps) {
  const { t } = useI18n();

  if (filteredCount === 0) {
    return (
      <div className="empty-state">
        <div className="empty-state-icon">
          <Package size={28} strokeWidth={1.5} />
        </div>
        <div className="empty-state-title">{t('No products found', 'ကုန်ပစ္စည်းမတွေ့ပါ')}</div>
        <div className="empty-state-text">
          {hasActiveFilters
            ? t(
                'Try adjusting your search or filter criteria',
                'ရှာဖွေမှု သို့မဟုတ် စစ်ထုတ်မှုကို ပြန်ပြင်ကြည့်ပါ'
              )
            : t('Create your first product to get started', 'စတင်ရန် ပထမကုန်ပစ္စည်းကိုဖန်တီးပါ')}
        </div>
        {!hasActiveFilters && canEdit && (
          <button
            className="btn btn-primary"
            onClick={onAddProduct}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Plus size={16} strokeWidth={2} />
            {t('Add Product', 'ကုန်ပစ္စည်းထည့်ရန်')}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="table-container">
      <table className="table">
        <thead>
          <tr>
            <th style={{ width: 52 }}></th>
            <th>{t('Product', 'ကုန်ပစ္စည်း')}</th>
            <th>SKU</th>
            <th>{t('Category', 'အမျိုးအစား')}</th>
            {canViewCost && <th style={{ textAlign: 'right' }}>{t('Cost', 'ကုန်ကျစရိတ်')}</th>}
            <th style={{ textAlign: 'right' }}>{t('Selling', 'ရောင်းဈေး')}</th>
            <th style={{ textAlign: 'right' }}>{t('Stock', 'ကုန်လက်ကျန်')}</th>
            <th>{t('Status', 'အခြေအနေ')}</th>
            <th style={{ width: 100 }}>{t('Actions', 'လုပ်ဆောင်ချက်')}</th>
          </tr>
        </thead>
        <tbody>
          {paginatedProducts.map((product) => {
            const isLowStock = product.stockQuantity <= product.lowStockThreshold;
            const stockColor = isLowStock ? 'var(--danger)' : 'var(--success)';
            const expiryInfo = getExpiryInfo(product.expiryDate);

            return (
              <tr key={product.id}>
                <td>
                  {product.imageUrl ? (
                    <button
                      type="button"
                      onClick={() => onPreviewImage(product)}
                      title={t('Click to enlarge', 'ချဲ့ကြည့်ရန် နှိပ်ပါ')}
                      style={{
                        width: 38,
                        height: 38,
                        padding: 0,
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--bg-tertiary)',
                        border: '1px solid var(--border-subtle)',
                        overflow: 'hidden',
                        cursor: 'zoom-in',
                        display: 'block',
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={product.imageUrl}
                        alt={product.name}
                        loading="lazy"
                        decoding="async"
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    </button>
                  ) : (
                    <ProductMonogram name={product.name} size={38} />
                  )}
                </td>

                <td>
                  <div>
                    <div style={{ fontWeight: 600, marginBottom: 2 }}>{product.name}</div>
                    {product.nameMm && (
                      <div
                        className="mm-text"
                        style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}
                      >
                        {product.nameMm}
                      </div>
                    )}
                    <div className="flex gap-xs" style={{ marginTop: 2, flexWrap: 'wrap' }}>
                      {product.productUnits && product.productUnits.length > 0 && (
                        <span
                          className="badge badge-info"
                          style={{
                            fontSize: '10px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                          }}
                          title={product.productUnits
                            .map(
                              (u) =>
                                `${u.unitName} (×${u.conversionFactor}) — ${formatCurrency(u.sellingPrice)}`
                            )
                            .join(', ')}
                        >
                          <Layers size={10} strokeWidth={2} />
                          {product.productUnits
                            .map((u) => `${u.unitName} ×${u.conversionFactor}`)
                            .join(', ')}
                        </span>
                      )}
                      {product.batchNumber && (
                        <span className="badge badge-neutral" style={{ fontSize: '10px' }}>
                          Batch: {product.batchNumber}
                        </span>
                      )}
                      {expiryInfo && expiryInfo.status === 'expired' && (
                        <span
                          className="badge badge-danger"
                          style={{
                            fontSize: '10px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                          }}
                        >
                          <AlertTriangle size={10} strokeWidth={2} />
                          {t('Expired', 'သက်တမ်းကုန်')} ({formatDate(expiryInfo.date)})
                        </span>
                      )}
                      {expiryInfo && expiryInfo.status === 'expiring_soon' && (
                        <span
                          className="badge badge-warning"
                          style={{
                            fontSize: '10px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                          }}
                        >
                          <Clock size={10} strokeWidth={2} />
                          {t('Exp', 'သက်တမ်း')}: {formatDate(expiryInfo.date)} ({expiryInfo.diffDays}d)
                        </span>
                      )}
                      {expiryInfo && expiryInfo.status === 'valid' && (
                        <span
                          className="badge badge-neutral"
                          style={{
                            fontSize: '10px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                          }}
                        >
                          <Calendar size={10} strokeWidth={2} />
                          {formatDate(expiryInfo.date)}
                        </span>
                      )}
                    </div>
                  </div>
                </td>

                <td>
                  <code
                    style={{
                      fontSize: 'var(--text-xs)',
                      fontFamily: 'var(--font-mono)',
                      background: 'var(--bg-tertiary)',
                      padding: '2px 6px',
                      borderRadius: 'var(--radius-sm)',
                    }}
                  >
                    {product.sku}
                  </code>
                </td>

                <td>
                  <span className="badge badge-primary">{product.category?.name || '—'}</span>
                </td>

                {canViewCost && (
                  <td
                    style={{
                      textAlign: 'right',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 'var(--text-sm)',
                    }}
                  >
                    {formatCurrency(product.costPrice)}
                  </td>
                )}

                <td
                  style={{
                    textAlign: 'right',
                    fontWeight: 700,
                    color: 'var(--primary)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 'var(--text-sm)',
                  }}
                >
                  {formatCurrency(product.sellingPrice)}
                </td>

                <td style={{ textAlign: 'right' }}>
                  <span style={{ color: stockColor, fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                    {formatQuantity(product.stockQuantity, product.unit)}
                  </span>
                  <span style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)', marginLeft: 4 }}>
                    {product.unit}
                  </span>
                </td>

                <td>
                  <span className={`badge ${product.isActive ? 'badge-success' : 'badge-neutral'}`}>
                    {product.isActive ? t('Active', 'အသုံးပြုနေ') : t('Inactive', 'ရပ်ဆိုင်းထား')}
                  </span>
                </td>

                <td>
                  <div className="table-actions">
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => onPrintLabel(product)}
                      title={t('Print Barcode Labels', 'ဘားကုဒ်စတစ်ကာ ထုတ်ရန်')}
                    >
                      <Barcode size={15} strokeWidth={1.75} />
                    </button>
                    {canEdit && (
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => onEditProduct(product)}
                        title={t('Edit product', 'ကုန်ပစ္စည်းပြင်ဆင်ရန်')}
                      >
                        <Pencil size={15} strokeWidth={1.75} />
                      </button>
                    )}
                    {allowDelete && (
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => onDeleteProduct(product)}
                        title={t('Delete product', 'ကုန်ပစ္စည်းဖျက်ရန်')}
                        style={{ color: 'var(--danger)' }}
                      >
                        <Trash2 size={15} strokeWidth={1.75} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
