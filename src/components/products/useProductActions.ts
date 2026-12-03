'use client';

import { useState, type Dispatch, type SetStateAction } from 'react';
import { useAppStore } from '@/lib/store';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { getMyanmarDateKey, isFractionalUnit } from '@/lib/utils';
import {
  emptyProductForm,
  generateRandomSKU,
  type ProductFormInput,
  type ProductUnitFormRow,
} from '@/components/products/ProductFormModal';
import type { ProductUnit } from '@/types';

export interface ProductCategoryRef {
  id: string;
  name: string;
  nameMm: string | null;
}

export interface ProductItem {
  id: string;
  name: string;
  nameMm: string | null;
  sku: string;
  barcode: string | null;
  categoryId: string;
  costPrice: number;
  sellingPrice: number;
  stockQuantity: number;
  lowStockThreshold: number;
  unit: string;
  batchNumber?: string | null;
  expiryDate?: string | Date | null;
  imageUrl: string | null;
  isActive: boolean;
  createdAt: string | Date;
  updatedAt: string | Date;
  category: ProductCategoryRef;
  productUnits?: ProductUnit[];
}

export interface ProductCategoryOption {
  id: string;
  name: string;
  nameMm: string | null;
  slug: string;
  isActive: boolean;
}

interface UseProductActionsOptions {
  canViewCost: boolean;
  setProducts: Dispatch<SetStateAction<ProductItem[]>>;
}

export function useProductActions({ canViewCost, setProducts }: UseProductActionsOptions) {
  const { addToast } = useToast();
  const { t } = useI18n();

  const [showModal, setShowModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(null);
  const [formData, setFormData] = useState<ProductFormInput>(emptyProductForm);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProductItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  function openAddModal() {
    setEditingProduct(null);
    setFormData({ ...emptyProductForm, sku: generateRandomSKU() });
    setFormErrors({});
    setShowModal(true);
  }

  function openEditModal(product: ProductItem) {
    setEditingProduct(product);
    const expStr = product.expiryDate ? getMyanmarDateKey(product.expiryDate) : '';
    setFormData({
      name: product.name,
      nameMm: product.nameMm || '',
      sku: product.sku,
      barcode: product.barcode || '',
      categoryId: product.categoryId,
      costPrice: String(product.costPrice ?? 0),
      sellingPrice: String(product.sellingPrice),
      stockQuantity: String(product.stockQuantity),
      lowStockThreshold: String(product.lowStockThreshold),
      unit: product.unit,
      batchNumber: product.batchNumber || '',
      expiryDate: expStr,
      imageUrl: product.imageUrl || '',
      isActive: product.isActive,
      productUnits: (product.productUnits ?? []).map((u) => ({
        id: u.id,
        unitName: u.unitName,
        nameMm: u.nameMm || '',
        conversionFactor: String(u.conversionFactor),
        sellingPrice: String(u.sellingPrice),
        barcode: u.barcode || '',
      })),
    });
    setFormErrors({});
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    setEditingProduct(null);
    setFormData(emptyProductForm);
    setFormErrors({});
  }

  function handleFormChange(
    field: keyof ProductFormInput,
    value: string | boolean | ProductUnitFormRow[]
  ) {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (formErrors[field]) {
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  }

  function validateForm(): boolean {
    const errors: Record<string, string> = {};
    if (!formData.name.trim()) {
      errors.name = t('Product name is required', 'ကုန်ပစ္စည်းအမည် ထည့်ရန်လိုအပ်ပါသည်');
    }
    if (!formData.sku.trim()) {
      errors.sku = t('SKU is required', 'SKU ထည့်ရန်လိုအပ်ပါသည်');
    }
    if (!formData.categoryId) {
      errors.categoryId = t('Category is required', 'အမျိုးအစား ရွေးချယ်ရန်လိုအပ်ပါသည်');
    }

    const selling = Number(formData.sellingPrice);
    if (canViewCost) {
      const cost = Number(formData.costPrice);
      if (isNaN(cost) || cost < 0) {
        errors.costPrice = t('Invalid cost price', 'အရင်းဈေး မှားယွင်းနေပါသည်');
      }
    }
    if (isNaN(selling) || selling < 0) {
      errors.sellingPrice = t('Invalid selling price', 'ရောင်းဈေး မှားယွင်းနေပါသည်');
    }

    const fractional = isFractionalUnit(formData.unit);
    const stock = Number(formData.stockQuantity);
    if (isNaN(stock) || stock < 0 || (!fractional && !Number.isInteger(stock))) {
      errors.stockQuantity = fractional
        ? t('Stock must be a non-negative number', 'ကုန်လက်ကျန်သည် သုည သို့မဟုတ် အပြုကိန်းဖြစ်ရပါမည်')
        : t('Stock must be a non-negative integer', 'ကုန်လက်ကျန်သည် အပြုကိန်းပြည့်ဖြစ်ရပါမည်');
    }

    const threshold = Number(formData.lowStockThreshold);
    if (isNaN(threshold) || threshold < 0 || (!fractional && !Number.isInteger(threshold))) {
      errors.lowStockThreshold = fractional
        ? t(
            'Threshold must be a non-negative number',
            'ကုန်နည်းသတ်မှတ်ချက်သည် သုည သို့မဟုတ် အပြုကိန်းဖြစ်ရပါမည်'
          )
        : t(
            'Threshold must be a non-negative integer',
            'ကုန်နည်းသတ်မှတ်ချက်သည် အပြုကိန်းပြည့်ဖြစ်ရပါမည်'
          );
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSave() {
    if (!validateForm()) return;

    const configuredUnits = formData.productUnits.filter(
      (u) => u.unitName.trim() || u.conversionFactor || u.sellingPrice || u.barcode.trim()
    );
    for (const u of configuredUnits) {
      if (!u.unitName.trim() || !(Number(u.conversionFactor) > 0) || !(Number(u.sellingPrice) > 0)) {
        addToast(
          t(
            'Each alternate unit must have a name, conversion factor > 0, and selling price > 0',
            'ယူနစ်အခွဲတိုင်းတွင် အမည်၊ ပါဝင်အရေအတွက် (> 0) နှင့် ရောင်းဈေး (> 0) မှန်ကန်စွာ ထည့်သွင်းရပါမည်'
          ),
          'error'
        );
        return;
      }
    }

    setSaving(true);

    try {
      const payload = {
        name: formData.name.trim(),
        nameMm: formData.nameMm.trim() || null,
        sku: formData.sku.trim(),
        barcode: formData.barcode.trim() || null,
        categoryId: formData.categoryId,
        ...(canViewCost
          ? { costPrice: Number(formData.costPrice) }
          : editingProduct
            ? {}
            : { costPrice: 0 }),
        sellingPrice: Number(formData.sellingPrice),
        ...(!editingProduct ? { stockQuantity: Number(formData.stockQuantity) } : {}),
        lowStockThreshold: Number(formData.lowStockThreshold),
        unit: formData.unit,
        batchNumber: formData.batchNumber.trim() || null,
        expiryDate: formData.expiryDate ? formData.expiryDate : null,
        imageUrl: formData.imageUrl.trim() || null,
        isActive: formData.isActive,
        productUnits: configuredUnits.map((u) => ({
          ...(u.id ? { id: u.id } : {}),
          unitName: u.unitName.trim(),
          nameMm: u.nameMm.trim() || null,
          conversionFactor: Number(u.conversionFactor),
          sellingPrice: Number(u.sellingPrice),
          barcode: u.barcode.trim() || null,
        })),
      };

      const url = editingProduct ? `/api/products/${editingProduct.id}` : '/api/products';
      const method = editingProduct ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        addToast(data.error || t('Failed to save product', 'ကုန်ပစ္စည်းသိမ်းမရပါ'), 'error');
        return;
      }

      if (editingProduct) {
        setProducts((prev) => prev.map((p) => (p.id === editingProduct.id ? data : p)));
        addToast(t('Product updated successfully', 'ကုန်ပစ္စည်းပြင်ဆင်ပြီးပါပြီ'), 'success');
      } else {
        setProducts((prev) => [data, ...prev]);
        addToast(t('Product created successfully', 'ကုန်ပစ္စည်းအသစ်ထည့်ပြီးပါပြီ'), 'success');
      }

      closeModal();
      useAppStore.getState().triggerLowStockRefresh();
    } catch {
      addToast(
        t('Network error. Please try again.', 'ကွန်ရက်ချို့ယွင်းချက်။ ထပ်ကြိုးစားပါ။'),
        'error'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);

    try {
      const res = await fetch(`/api/products/${deleteTarget.id}`, {
        method: 'DELETE',
      });

      const data = await res.json();

      if (!res.ok) {
        addToast(data.error || t('Failed to delete product', 'ကုန်ပစ္စည်းဖျက်မရပါ'), 'error');
        return;
      }

      setProducts((prev) =>
        prev.map((p) => (p.id === deleteTarget.id ? { ...p, isActive: false } : p))
      );
      addToast(t('Product deactivated successfully', 'ကုန်ပစ္စည်းရပ်ဆိုင်းပြီးပါပြီ'), 'success');
      useAppStore.getState().triggerLowStockRefresh();
      setDeleteTarget(null);
    } catch {
      addToast(
        t('Network error. Please try again.', 'ကွန်ရက်ချို့ယွင်းချက်။ ထပ်ကြိုးစားပါ။'),
        'error'
      );
    } finally {
      setDeleting(false);
    }
  }

  return {
    showModal,
    editingProduct,
    formData,
    formErrors,
    saving,
    deleteTarget,
    setDeleteTarget,
    deleting,
    openAddModal,
    openEditModal,
    closeModal,
    handleFormChange,
    handleSave,
    handleDelete,
  };
}
