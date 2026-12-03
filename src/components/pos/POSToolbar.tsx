'use client';

import type { KeyboardEvent, RefObject } from 'react';
import { useI18n } from '@/lib/i18n';
import {
  ChevronLeft,
  WifiOff,
  RefreshCw,
  PauseCircle,
  X,
  Keyboard,
  Camera,
  Monitor,
} from '@/components/ui/Icons';
import type { POSCategory } from '@/components/pos/usePOSKeyboardAndScan';

interface POSToolbarProps {
  businessName: string;
  searchRef: RefObject<HTMLInputElement | null>;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onSearchKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void;
  isOnline: boolean;
  canUseOfflineQueue: boolean;
  queuedCount: number;
  isSyncing: boolean;
  failedCount: number;
  heldCount: number;
  canUseCustomerDisplay: boolean;
  showOutOfStock: boolean;
  onToggleOutOfStock: () => void;
  hasOpenShift: boolean | null;
  categories: POSCategory[];
  selectedCategory: string | null;
  onSelectCategory: (categoryId: string | null) => void;
  onExitPos: () => void;
  onOpenShifts: () => void;
  onOpenQueued: () => void;
  onOpenFailedQueue: () => void;
  onOpenHeldBills: () => void;
  onOpenCameraScanner: () => void;
  onOpenCustomerDisplay: () => void;
  onOpenShortcuts: () => void;
}

export function POSToolbar({
  businessName,
  searchRef,
  searchQuery,
  onSearchChange,
  onSearchKeyDown,
  isOnline,
  canUseOfflineQueue,
  queuedCount,
  isSyncing,
  failedCount,
  heldCount,
  canUseCustomerDisplay,
  showOutOfStock,
  onToggleOutOfStock,
  hasOpenShift,
  categories,
  selectedCategory,
  onSelectCategory,
  onExitPos,
  onOpenShifts,
  onOpenQueued,
  onOpenFailedQueue,
  onOpenHeldBills,
  onOpenCameraScanner,
  onOpenCustomerDisplay,
  onOpenShortcuts,
}: POSToolbarProps) {
  const { language, t } = useI18n();

  return (
    <>
      {/* Search Header */}
      <div className="pos-products-header">
        <button className="pos-exit-btn" onClick={onExitPos} title={t('exitPos')}>
          <ChevronLeft size={16} strokeWidth={2} />
          <span>{businessName}</span>
        </button>
        <div className="pos-search-wrap">
          <label className="sr-only" htmlFor="pos-product-search">
            {t('searchProducts')}
          </label>
          <input
            id="pos-product-search"
            ref={searchRef}
            type="search"
            className="input input-search"
            placeholder={t('searchProducts')}
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={onSearchKeyDown}
            autoComplete="off"
          />
          {searchQuery && (
            <button
              className="pos-search-clear"
              type="button"
              onClick={() => onSearchChange('')}
              aria-label={t('clearProductSearch')}
            >
              <X size={14} strokeWidth={2} />
            </button>
          )}
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-xs)',
            fontSize: 'var(--text-xs)',
            color: 'var(--text-muted)',
            whiteSpace: 'nowrap',
          }}
        >
          {!isOnline && (
            <span
              className="badge badge-danger"
              title={
                canUseOfflineQueue
                  ? t(
                      'Offline mode active — sales will queue locally',
                      'အော့ဖ်လိုင်းမုဒ် — အရောင်းများကို ယာယီသိမ်းထားပါမည်'
                    )
                  : t(
                      'Offline — internet connection required on Free plan',
                      'အော့ဖ်လိုင်း — Free Plan တွင် အင်တာနက်လိုအပ်ပါသည်'
                    )
              }
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <WifiOff size={12} strokeWidth={2} /> {t('Offline', 'အော့ဖ်လိုင်း')}
            </span>
          )}
          {queuedCount > 0 && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onOpenQueued}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <RefreshCw size={13} strokeWidth={1.75} />
              {isSyncing
                ? t('Syncing...', 'ချိတ်ဆက်နေသည်...')
                : `${t('Queued', 'စောင့်ဆိုင်းနေ')} (${queuedCount})`}
            </button>
          )}
          {failedCount > 0 && (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={onOpenFailedQueue}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              {t('Failed Sync', 'စာရင်းသွင်းမအောင်')} ({failedCount})
            </button>
          )}
          {heldCount > 0 && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onOpenHeldBills}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <PauseCircle size={13} strokeWidth={1.75} />
              {t('Held', 'ဆိုင်းငံ့')} ({heldCount})
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onOpenCameraScanner}
            title={t('Scan Barcode with Camera', 'ကင်မရာဖြင့် ဘားကုဒ်ဖတ်ရန်')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 8px' }}
          >
            <Camera size={14} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onOpenCustomerDisplay}
            title={
              canUseCustomerDisplay
                ? t('Open Customer Display', 'ဖောက်သည်မျက်နှာပြင် ဖွင့်ရန်')
                : t('Customer Display (Pro Plan)', 'ဖောက်သည်မျက်နှာပြင် (Pro Plan)')
            }
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '4px 8px',
              opacity: canUseCustomerDisplay ? 1 : 0.55,
            }}
          >
            <Monitor size={14} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onOpenShortcuts}
            title={t('Keyboard Shortcuts (?)', 'ကီးဘုတ်ဖြတ်လမ်းခလုတ်များ (?)')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 8px' }}
          >
            <Keyboard size={14} strokeWidth={1.75} />
            <span>?</span>
          </button>
        </div>
        <div className="pos-toolbar-meta" aria-label={t('posShortcuts')}>
          <span className="pos-key-hint">
            <kbd>F2</kbd> {t('search')}
          </span>
          <button
            className={`pos-stock-toggle${showOutOfStock ? ' active' : ''}`}
            type="button"
            aria-pressed={showOutOfStock}
            onClick={onToggleOutOfStock}
          >
            {showOutOfStock ? t('hideUnavailable') : t('showUnavailable')}
          </button>
        </div>
      </div>

      {/* Shift Banner */}
      <div
        className={`pos-shift-banner${
          hasOpenShift === true ? ' is-open' : hasOpenShift === false ? ' is-closed' : ''
        }`}
      >
        <span className="pos-shift-dot" aria-hidden="true" />
        {hasOpenShift === true && <span>{t('cashShiftOpen')}</span>}
        {hasOpenShift === false && (
          <>
            <span>{t('cashShiftRequired')}</span>
            <button type="button" onClick={onOpenShifts}>
              {t('openShift')}
            </button>
          </>
        )}
        {hasOpenShift === null && <span>{t('checkingShift')}</span>}
      </div>

      {/* Category Filters */}
      <div className="pos-categories" role="tablist" aria-label={t('productCategories')}>
        <button
          className={`pos-category-btn ${selectedCategory === null ? 'active' : ''}`}
          onClick={() => onSelectCategory(null)}
          type="button"
          role="tab"
          aria-selected={selectedCategory === null}
        >
          {t('all')}
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            className={`pos-category-btn ${selectedCategory === cat.id ? 'active' : ''}`}
            onClick={() => onSelectCategory(selectedCategory === cat.id ? null : cat.id)}
            type="button"
            role="tab"
            aria-selected={selectedCategory === cat.id}
          >
            {language === 'mm' && cat.nameMm ? cat.nameMm : cat.name}
          </button>
        ))}
      </div>
    </>
  );
}
