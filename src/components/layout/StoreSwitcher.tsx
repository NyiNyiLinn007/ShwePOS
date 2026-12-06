'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import type { ActiveStoreContext, StoreSummary } from '@/lib/tenantContext';
import { Building2, ChevronDown, Check, Plus, X } from '@/components/ui/Icons';

interface StoreSwitcherProps {
  activeStore: ActiveStoreContext;
  stores: StoreSummary[];
  collapsed: boolean;
}

export function StoreSwitcher({ activeStore, stores, collapsed }: StoreSwitcherProps) {
  const { t } = useI18n();
  const { addToast } = useToast();

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [branchName, setBranchName] = useState('');
  const [branchPhone, setBranchPhone] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [creating, setCreating] = useState(false);
  const [quotaError, setQuotaError] = useState<string | null>(null);

  async function handleSwitchStore(targetStoreId: string) {
    if (targetStoreId === activeStore.id) {
      setOpen(false);
      return;
    }
    setSwitchingId(targetStoreId);
    try {
      const res = await fetch('/api/stores/switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storeId: targetStoreId }),
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t('Failed to switch store', 'ဆိုင်ပြောင်းလဲမှု မအောင်မြင်ပါ'), 'error');
        return;
      }
      window.location.href = '/';
    } catch {
      addToast(t('networkError'), 'error');
    } finally {
      setSwitchingId(null);
      setOpen(false);
    }
  }

  async function handleCreateBranch(e: React.FormEvent) {
    e.preventDefault();
    if (!branchName.trim()) {
      addToast(t('Store name is required', 'ဆိုင်အမည် ထည့်ရန်လိုအပ်ပါသည်'), 'error');
      return;
    }
    setCreating(true);
    setQuotaError(null);
    try {
      const res = await fetch('/api/stores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: branchName.trim(),
          phone: branchPhone.trim() || null,
          address: branchAddress.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || t('Failed to create store branch', 'ဆိုင်ခွဲအသစ်ဖန်တီးမှု မအောင်မြင်ပါ');
        if (data.code === 'PLAN_LIMIT_REACHED') {
          setQuotaError(msg);
        }
        addToast(msg, 'error');
        return;
      }
      addToast(t('New store branch created!', 'ဆိုင်ခွဲအသစ် ဖန်တီးပြီးပါပြီ!'), 'success');
      window.location.href = '/';
    } catch {
      addToast(t('networkError'), 'error');
    } finally {
      setCreating(false);
    }
  }

  return (
    <>
      <div
        ref={containerRef}
        style={{
          padding: collapsed ? '0 10px 8px' : '0 10px 10px',
          position: 'relative',
          display: collapsed ? 'flex' : 'block',
          justifyContent: collapsed ? 'center' : undefined,
        }}
      >
        {collapsed ? (
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => setOpen((v) => !v)}
            title={`${activeStore.name} (${activeStore.effectivePlanCode})`}
            aria-label={t('Switch Store', 'ဆိုင်ပြောင်းရန်')}
            aria-expanded={open}
          >
            <Building2 size={16} strokeWidth={1.75} style={{ color: 'var(--primary)' }} />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 10px',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-default)',
              borderRadius: 'var(--radius-md)',
              cursor: 'pointer',
              textAlign: 'left',
              color: 'var(--text-primary)',
            }}
          >
            <Building2 size={15} strokeWidth={1.75} style={{ color: 'var(--primary)', flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: 'var(--text-xs)',
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {activeStore.name}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', gap: 6, alignItems: 'center' }}>
                <span>{activeStore.roleName}</span>
                <span>•</span>
                <span style={{ color: 'var(--primary)', fontWeight: 600 }}>
                  {activeStore.effectivePlanCode}
                </span>
              </div>
            </div>
            <ChevronDown size={14} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
          </button>
        )}

        {open && (
          <div
            style={{
              position: 'absolute',
              ...(collapsed
                ? { top: 0, left: 'calc(100% + 6px)', width: 224 }
                : { top: 'calc(100% - 4px)', left: 10, right: 10 }),
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-default)',
              borderRadius: 'var(--radius-md)',
              boxShadow: 'var(--shadow-lg)',
              zIndex: 'var(--z-dropdown)',
              padding: 6,
            }}
          >
            <div
              style={{
                fontSize: 10,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: 'var(--text-muted)',
                padding: '4px 8px',
              }}
            >
              {t('Your Stores', 'သင့်ဆိုင်များ')} ({stores.length})
            </div>

            <div style={{ maxHeight: 200, overflowY: 'auto' }}>
              {stores.map((s) => {
                const isCurrent = s.id === activeStore.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={switchingId === s.id}
                    onClick={() => handleSwitchStore(s.id)}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '7px 8px',
                      border: 'none',
                      borderRadius: 'var(--radius-sm)',
                      background: isCurrent ? 'var(--bg-secondary)' : 'transparent',
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 'var(--text-xs)',
                          fontWeight: isCurrent ? 700 : 500,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {s.name}
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                        {s.roleName} · {s.effectivePlanCode || s.planCode}
                      </div>
                    </div>
                    {isCurrent && <Check size={14} style={{ color: 'var(--primary)', flexShrink: 0 }} />}
                  </button>
                );
              })}
            </div>

            {activeStore.isOwner && (
              <div style={{ borderTop: '1px solid var(--border-subtle)', marginTop: 4, paddingTop: 4 }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setOpen(false);
                    setQuotaError(null);
                    setShowCreateModal(true);
                  }}
                  style={{ width: '100%', justifyContent: 'flex-start', gap: 6, fontSize: 'var(--text-xs)' }}
                >
                  <Plus size={14} />
                  {t('Create New Branch', 'ဆိုင်ခွဲအသစ် ထည့်ရန်')}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {showCreateModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="modal-backdrop" onClick={() => setShowCreateModal(false)}>
            <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
              <div className="modal-header">
                <span className="modal-title">{t('Create New Store Branch', 'ဆိုင်ခွဲအသစ် ဖန်တီးရန်')}</span>
                <button
                  className="btn btn-ghost btn-icon"
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                >
                  <X size={16} strokeWidth={1.75} />
                </button>
              </div>
              <form onSubmit={handleCreateBranch}>
                <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
                  {quotaError && (
                    <div
                      role="alert"
                      style={{
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--warning-light)',
                        border: '1px solid var(--warning)',
                        fontSize: 'var(--text-xs)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <span>{quotaError}</span>
                      <Link
                        href="/billing"
                        onClick={() => setShowCreateModal(false)}
                        style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'underline' }}
                      >
                        {t('Add Extra Branch Add-On in Billing →', 'Billing တွင် ဆိုင်ခွဲ Add-On ထပ်တိုးရန် →')}
                      </Link>
                    </div>
                  )}
                  <div className="input-group">
                    <label className="input-label">{t('Branch / Shop Name', 'ဆိုင်ခွဲအမည်')} *</label>
                    <input
                      type="text"
                      className="input"
                      required
                      value={branchName}
                      onChange={(e) => setBranchName(e.target.value)}
                      placeholder={t('e.g. Shwe Mini Mart - Mandalay', 'ဥပမာ - ရွှေမီနီမတ် (မန္တလေး)')}
                    />
                  </div>
                  <div className="input-group">
                    <label className="input-label">{t('Phone', 'ဖုန်းနံပါတ်')}</label>
                    <input
                      type="text"
                      className="input"
                      value={branchPhone}
                      onChange={(e) => setBranchPhone(e.target.value)}
                      placeholder="09-xxxxxxxxx"
                    />
                  </div>
                  <div className="input-group">
                    <label className="input-label">{t('Address', 'လိပ်စာ')}</label>
                    <input
                      type="text"
                      className="input"
                      value={branchAddress}
                      onChange={(e) => setBranchAddress(e.target.value)}
                      placeholder={t('Shop address', 'ဆိုင်လိပ်စာ')}
                    />
                  </div>
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setShowCreateModal(false)}
                    disabled={creating}
                  >
                    {t('Cancel', 'ပယ်ဖျက်ရန်')}
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={creating}>
                    {creating ? t('Creating...', 'ဖန်တီးနေသည်...') : t('Create Branch', 'ဆိုင်ခွဲဖန်တီးရန်')}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
