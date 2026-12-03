'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { formatCurrency } from '@/lib/utils';
import { X, Info } from '@/components/ui/Icons';
import {
  ProductFormModal,
  type ProductFormInput,
  type ProductUnitFormRow,
} from '@/components/products/ProductFormModal';
import { BarcodeStickerModal } from '@/components/products/BarcodeStickerModal';
import { ImageLightboxModal } from '@/components/ui/ImageLightboxModal';
import type {
  ProductItem,
  ProductCategoryOption,
} from '@/components/products/useProductActions';

interface ProductsModalsProps {
  showModal: boolean;
  editingProduct: ProductItem | null;
  allowDelete: boolean;
  canViewCost: boolean;
  canUseMultiUnit: boolean;
  formData: ProductFormInput;
  formErrors: Record<string, string>;
  categories: ProductCategoryOption[];
  saving: boolean;
  deleteTarget: ProductItem | null;
  deleting: boolean;
  labelTarget: ProductItem | null;
  imagePreviewTarget: ProductItem | null;
  onFormChange: (
    field: keyof ProductFormInput,
    value: string | boolean | ProductUnitFormRow[]
  ) => void;
  onSave: () => void;
  onCloseForm: () => void;
  onCloseDelete: () => void;
  onConfirmDelete: () => void;
  onCloseLabel: () => void;
  onCloseImagePreview: () => void;
}

export function ProductsModals({
  showModal,
  editingProduct,
  allowDelete,
  canViewCost,
  canUseMultiUnit,
  formData,
  formErrors,
  categories,
  saving,
  deleteTarget,
  deleting,
  labelTarget,
  imagePreviewTarget,
  onFormChange,
  onSave,
  onCloseForm,
  onCloseDelete,
  onConfirmDelete,
  onCloseLabel,
  onCloseImagePreview,
}: ProductsModalsProps) {
  const { language, t } = useI18n();

  return (
    <>
      <ProductFormModal
        isOpen={showModal}
        isEditing={!!editingProduct}
        canDeactivate={allowDelete}
        canViewCost={canViewCost}
        canUseMultiUnit={canUseMultiUnit}
        formData={formData}
        formErrors={formErrors}
        categories={categories}
        saving={saving}
        onChange={onFormChange}
        onSave={onSave}
        onClose={onCloseForm}
      />

      {deleteTarget && (
        <div className="modal-backdrop" onClick={onCloseDelete}>
          <div
            className="modal"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 440 }}
          >
            <div className="modal-header">
              <h2 className="modal-title">{t('Deactivate Product', 'ကုန်ပစ္စည်းရပ်ဆိုင်းရန်')}</h2>
              <button className="btn btn-ghost btn-icon" onClick={onCloseDelete}>
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>
            <div className="modal-body">
              <p
                style={{
                  fontSize: 'var(--text-sm)',
                  color: 'var(--text-secondary)',
                  lineHeight: 1.6,
                }}
              >
                {t('Are you sure you want to deactivate', 'ရပ်ဆိုင်းလိုသည်မှာ သေချာပါသလား')}{' '}
                <strong style={{ color: 'var(--text-primary)' }}>{deleteTarget.name}</strong>?
              </p>
              <div
                style={{
                  marginTop: 'var(--space-md)',
                  padding: 'var(--space-md)',
                  background: 'var(--info-light)',
                  borderRadius: 'var(--radius-md)',
                  fontSize: 'var(--text-sm)',
                  color: 'var(--info)',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                }}
              >
                <Info size={16} strokeWidth={1.75} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  {t(
                    'The product will be set to inactive rather than permanently deleted to preserve sales history.',
                    'အရောင်းမှတ်တမ်းကိုထိန်းသိမ်းရန် ကုန်ပစ္စည်းကိုအပြီးတိုင်ဖျက်မည်မဟုတ်ဘဲ ရပ်ဆိုင်းထားမည်ဖြစ်ပါသည်။'
                  )}
                </span>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={onCloseDelete} disabled={deleting}>
                {t('Cancel', 'မလုပ်တော့ပါ')}
              </button>
              <button className="btn btn-danger" onClick={onConfirmDelete} disabled={deleting}>
                {deleting
                  ? t('Deactivating...', 'ရပ်ဆိုင်းနေသည်...')
                  : t('Deactivate', 'ရပ်ဆိုင်းရန်')}
              </button>
            </div>
          </div>
        </div>
      )}

      <BarcodeStickerModal product={labelTarget} onClose={onCloseLabel} />

      <ImageLightboxModal
        isOpen={Boolean(imagePreviewTarget?.imageUrl)}
        src={imagePreviewTarget?.imageUrl || ''}
        alt={imagePreviewTarget?.name || 'Product Image'}
        title={
          imagePreviewTarget
            ? language === 'mm' && imagePreviewTarget.nameMm
              ? `${imagePreviewTarget.name} (${imagePreviewTarget.nameMm})`
              : imagePreviewTarget.name
            : undefined
        }
        subtitle={imagePreviewTarget ? `SKU: ${imagePreviewTarget.sku}` : undefined}
        highlightText={
          imagePreviewTarget ? formatCurrency(imagePreviewTarget.sellingPrice) : undefined
        }
        whiteFrame={false}
        onClose={onCloseImagePreview}
      />
    </>
  );
}
