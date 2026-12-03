'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { Plus, FolderOpen, Package, Pencil, Trash2 } from '@/components/ui/Icons';
import {
  CategoryDeleteModal,
  CategoryFormModal,
  type CategoryFormData,
  type CategoryRecord,
} from '@/components/categories/CategoryModals';

const emptyForm: CategoryFormData = {
  name: '',
  nameMm: '',
  description: '',
  slug: '',
  isActive: true,
};

function slugify(text: string): string {
  const ascii = text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (ascii) return ascii;
  const trimmed = text.trim();
  if (!trimmed) return '';
  const codePart = Array.from(trimmed)
    .slice(0, 8)
    .map((ch) => (ch.codePointAt(0) ?? 0).toString(36))
    .join('');
  return `cat-${codePart}`.slice(0, 60);
}

interface CategoriesClientProps {
  initialCategories: CategoryRecord[];
  userRole?: string;
  canEdit?: boolean;
  canDelete?: boolean;
}

export function CategoriesClient({
  initialCategories,
  userRole = 'ADMIN',
  canEdit = true,
  canDelete,
}: CategoriesClientProps) {
  const router = useRouter();
  const allowDelete = canDelete ?? userRole === 'ADMIN';
  const { addToast } = useToast();
  const { language, t } = useI18n();
  const [categories, setCategories] = useState<CategoryRecord[]>(initialCategories);
  useEffect(() => {
    setCategories(initialCategories);
  }, [initialCategories]);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryRecord | null>(null);
  const [formData, setFormData] = useState<CategoryFormData>(emptyForm);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CategoryRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [autoSlug, setAutoSlug] = useState(true);

  const filteredCategories = useMemo(() => {
    if (!search.trim()) return categories;
    const q = search.toLowerCase();
    return categories.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.nameMm && c.nameMm.includes(search)) ||
        (c.description && c.description.toLowerCase().includes(q))
    );
  }, [categories, search]);

  function openAddModal() {
    setEditingCategory(null);
    setFormData(emptyForm);
    setFormErrors({});
    setAutoSlug(true);
    setShowModal(true);
  }

  function openEditModal(category: CategoryRecord) {
    setEditingCategory(category);
    setFormData({
      name: category.name,
      nameMm: category.nameMm || '',
      description: category.description || '',
      slug: category.slug,
      isActive: category.isActive,
    });
    setFormErrors({});
    setAutoSlug(false);
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    setEditingCategory(null);
    setFormData(emptyForm);
    setFormErrors({});
  }

  function handleFormChange(field: keyof CategoryFormData, value: string | boolean) {
    setFormData((prev) => {
      const next = { ...prev, [field]: value };
      if (field === 'name' && autoSlug && typeof value === 'string') {
        next.slug = slugify(value);
      }
      return next;
    });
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
    if (!formData.name.trim()) errors.name = t('Category name is required', 'အမျိုးအစားအမည်ထည့်ရန်လိုပါသည်');
    if (!formData.slug.trim()) errors.slug = t('Slug is required', 'Slug ထည့်ရန်လိုပါသည်');
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSave() {
    if (!validateForm()) return;
    setSaving(true);
    try {
      const url = editingCategory ? `/api/categories/${editingCategory.id}` : '/api/categories';
      const method = editingCategory ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name.trim(),
          nameMm: formData.nameMm.trim() || null,
          description: formData.description.trim() || null,
          slug: formData.slug.trim(),
          isActive: formData.isActive,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t('Failed to save category', 'အမျိုးအစားသိမ်းမရပါ'), 'error');
        return;
      }
      if (editingCategory) {
        setCategories((prev) => prev.map((c) => (c.id === editingCategory.id ? data : c)));
        addToast(t('Category updated successfully', 'အမျိုးအစားပြင်ဆင်ပြီးပါပြီ'), 'success');
      } else {
        setCategories((prev) => [...prev, data]);
        addToast(t('Category created successfully', 'အမျိုးအစားအသစ်ထည့်ပြီးပါပြီ'), 'success');
      }
      closeModal();
      router.refresh();
    } catch {
      addToast(t('Network error. Please try again.', 'ကွန်ရက်ချို့ယွင်းချက်။ ထပ်ကြိုးစားပါ။'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/categories/${deleteTarget.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t('Failed to delete category', 'အမျိုးအစားဖျက်မရပါ'), 'error');
        return;
      }
      setCategories((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      addToast(t('Category deleted successfully', 'အမျိုးအစားဖျက်ပြီးပါပြီ'), 'success');
      setDeleteTarget(null);
      router.refresh();
    } catch {
      addToast(t('Network error. Please try again.', 'ကွန်ရက်ချို့ယွင်းချက်။ ထပ်ကြိုးစားပါ။'), 'error');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">{t('Categories', 'အမျိုးအစားများ')}</h1>
          <p className="page-subtitle mm-text">{t('Category Management', 'အမျိုးအစားစီမံခန့်ခွဲမှု')}</p>
        </div>
        <div className="page-actions">
          {canEdit && (
            <button
              className="btn btn-primary"
              onClick={openAddModal}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Plus size={16} strokeWidth={2} />
              {t('Add Category', 'အမျိုးအစားထည့်ရန်')}
            </button>
          )}
        </div>
      </div>

      <div className="page-body">
        <div style={{ marginBottom: 'var(--space-lg)', maxWidth: 400 }}>
          <input
            type="text"
            className="input input-search"
            placeholder={t('Search categories...', 'အမျိုးအစားရှာပါ...')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {filteredCategories.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">
              <FolderOpen size={28} strokeWidth={1.5} />
            </div>
            <div className="empty-state-title">{t('No categories found', 'အမျိုးအစားမတွေ့ပါ')}</div>
            <div className="empty-state-text">
              {search
                ? t('Try a different search term', 'အခြားရှာဖွေချက်ဖြင့် ရှာကြည့်ပါ')
                : t('Create your first category to get started', 'စတင်ရန် ပထမအမျိုးအစားကိုဖန်တီးပါ')}
            </div>
            {!search && canEdit && (
              <button
                className="btn btn-primary"
                onClick={openAddModal}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Plus size={16} strokeWidth={2} />
                {t('Add Category', 'အမျိုးအစားထည့်ရန်')}
              </button>
            )}
          </div>
        ) : (
          <div className="grid-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
            {filteredCategories.map((category) => (
              <div key={category.id} className="glass-card" style={{ padding: 'var(--space-lg)' }}>
                <div className="flex items-center justify-between" style={{ marginBottom: 'var(--space-md)' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h3 style={{ fontSize: 'var(--text-lg)', fontWeight: 700, marginBottom: 2 }}>
                      {category.name}
                    </h3>
                    {category.nameMm && (
                      <p className="mm-text" style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                        {category.nameMm}
                      </p>
                    )}
                  </div>
                  <span className={`badge ${category.isActive ? 'badge-success' : 'badge-neutral'}`}>
                    {category.isActive ? t('Active', 'အသုံးပြုနေ') : t('Inactive', 'ရပ်ဆိုင်းထား')}
                  </span>
                </div>

                {category.description && (
                  <p
                    style={{
                      fontSize: 'var(--text-sm)',
                      color: 'var(--text-muted)',
                      marginBottom: 'var(--space-md)',
                      lineHeight: 1.5,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {category.description}
                  </p>
                )}

                <div className="flex items-center justify-between" style={{ marginTop: 'auto' }}>
                  <div
                    style={{
                      fontSize: 'var(--text-sm)',
                      color: 'var(--text-secondary)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'var(--space-xs)',
                    }}
                  >
                    <Package size={15} strokeWidth={1.75} />
                    <span>
                      {category._count.products} {t('product', 'ခု')}
                      {language !== 'mm' && category._count.products !== 1 ? 's' : ''}
                    </span>
                  </div>
                  <div className="table-actions">
                    {canEdit && (
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => openEditModal(category)}
                        title={t('Edit', 'ပြင်ဆင်ရန်')}
                      >
                        <Pencil size={15} strokeWidth={1.75} />
                      </button>
                    )}
                    {allowDelete && (
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => setDeleteTarget(category)}
                        title={t('Delete', 'ဖျက်ရန်')}
                        style={{ color: 'var(--danger)' }}
                      >
                        <Trash2 size={15} strokeWidth={1.75} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <CategoryFormModal
        isOpen={showModal}
        editingCategory={editingCategory}
        formData={formData}
        formErrors={formErrors}
        autoSlug={autoSlug}
        allowDelete={allowDelete}
        saving={saving}
        onToggleAutoSlug={() => setAutoSlug((prev) => !prev)}
        onDisableAutoSlug={() => setAutoSlug(false)}
        onChange={handleFormChange}
        onSave={handleSave}
        onClose={closeModal}
      />

      <CategoryDeleteModal
        target={deleteTarget}
        deleting={deleting}
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </>
  );
}
