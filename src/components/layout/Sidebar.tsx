'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { THEME_ACCENTS, useAppStore } from '@/lib/store';
import { useI18n } from '@/lib/i18n';
import { getFirstGrapheme, getInitials } from '@/lib/utils';
import { useSettingsStore } from '@/store/settingsStore';
import { useCartStore } from '@/store/cartStore';
import { useOfflineQueueStore } from '@/store/offlineQueueStore';
import { clearCustomerDisplayStorage } from '@/lib/customerDisplayChannel';
import { NAV_ITEMS } from '@/lib/constants';
import type { UserRole } from '@/lib/constants';
import {
  getRequiredPlanFeatureForModule,
  hasModulePermission,
  type ModuleKey,
} from '@/lib/permissions';
import type { ActiveStoreContext, StoreSummary } from '@/lib/tenantContext';
import { StoreSwitcher } from '@/components/layout/StoreSwitcher';
import {
  NavIcon,
  Menu,
  ChevronLeft,
  ChevronRight,
  Sun,
  Moon,
  LogOut,
  Lock,
  Shield,
  CreditCard,
} from '@/components/ui/Icons';

interface SidebarProps {
  userName: string;
  userRole: UserRole;
  userEmail: string;
  isPlatformAdmin?: boolean;
  activeStore: ActiveStoreContext;
  stores: StoreSummary[];
}

export default function Sidebar({
  userName,
  userRole,
  userEmail,
  isPlatformAdmin = false,
  activeStore,
  stores,
}: SidebarProps) {
  const pathname = usePathname();
  const {
    theme,
    accent,
    language,
    sidebarCollapsed,
    toggleSidebar,
    toggleTheme,
    setAccent,
    toggleLanguage,
    lowStockRefreshKey,
  } = useAppStore();
  const { t } = useI18n();
  const { businessName } = useSettingsStore();
  const [lowStockCount, setLowStockCount] = useState(0);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isTabletCompact, setIsTabletCompact] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 769px) and (max-width: 992px)');
    const sync = () => setIsTabletCompact(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!showUserMenu) return;
    function handleOutside(e: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setShowUserMenu(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setShowUserMenu(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [showUserMenu]);

  const effectiveCollapsed = (sidebarCollapsed || isTabletCompact) && !mobileOpen;

  const canViewInventory = hasModulePermission(
    activeStore.permissions,
    'inventory',
    'view',
    activeStore.isOwner
  );

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!canViewInventory) {
      setLowStockCount(0);
      return;
    }
    const fetchLowStock = async () => {
      try {
        const res = await fetch('/api/inventory/low-stock-count');
        if (res.ok) {
          const data = await res.json();
          setLowStockCount(data.count ?? 0);
        }
      } catch {
        // silently ignore if API not available yet
      }
    };
    fetchLowStock();
    const interval = setInterval(fetchLowStock, 60000);
    return () => clearInterval(interval);
  }, [lowStockRefreshKey, canViewInventory, activeStore.id]);

  const filteredItems = NAV_ITEMS.filter((item) => {
    if (item.key === 'users') {
      return (
        hasModulePermission(activeStore.permissions, 'users', 'view', activeStore.isOwner) ||
        hasModulePermission(activeStore.permissions, 'roles', 'view', activeStore.isOwner)
      );
    }
    return hasModulePermission(
      activeStore.permissions,
      item.key as ModuleKey,
      'view',
      activeStore.isOwner
    );
  });

  const sections = ['main', 'management', 'analytics'] as const;

  const handleLogout = async () => {
    const queuedCount = useOfflineQueueStore.getState().queuedSales.length;
    if (queuedCount > 0) {
      const ok = window.confirm(
        t(
          `You have ${queuedCount} unsynced offline sale(s). They will stay saved for your account on this device until you sign back in. Sign out anyway?`,
          `စာရင်းမသွင်းရသေးသော အော့ဖ်လိုင်းအရောင်း ${queuedCount} ခု ရှိနေပါသည်။ သင့်အကောင့်ဖြင့် ပြန်ဝင်ချိန်အထိ ဤစက်ထဲတွင် သိမ်းထားပေးမည်ဖြစ်သည်။ ထွက်မည်လား?`
        )
      );
      if (!ok) return;
    }
    // Clear shared-terminal sensitive tenant/user state cleanly
    useCartStore.getState().clearOnLogout();
    useOfflineQueueStore.getState().detachOnLogout();
    useSettingsStore.getState().resetForStore('');
    clearCustomerDisplayStorage();
    try {
      window.localStorage.removeItem('shwepos-settings');
      window.sessionStorage.removeItem('shwepos-prefill-po');
    } catch {
      // ignore storage errors
    }
    try { await fetch('/api/auth/signout-cleanup', { method: 'POST' }); } catch { /* ignore */ }
    await signOut({ callbackUrl: '/login' });
  };

  const openMobileNav = () => {
    if (sidebarCollapsed) toggleSidebar();
    setMobileOpen(true);
  };

  const displayBrand = businessName || activeStore.name;

  return (
    <>
      <button
        className="mobile-nav-trigger"
        type="button"
        onClick={openMobileNav}
        aria-label={t('openNavigation')}
        aria-expanded={mobileOpen}
      >
        <Menu size={20} strokeWidth={1.75} />
      </button>
      {mobileOpen && (
        <button
          className="mobile-nav-backdrop"
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label={t('closeNavigation')}
        />
      )}
      <aside
        className={`sidebar${effectiveCollapsed ? ' collapsed' : ''}${mobileOpen ? ' mobile-open' : ''}`}
        style={effectiveCollapsed ? { width: 'var(--sidebar-collapsed)' } : undefined}
      >
        {/* Logo */}
        <div className="sidebar-logo">
          <div className="sidebar-logo-icon">{getFirstGrapheme(displayBrand)}</div>
          {!effectiveCollapsed && (
            <span className="sidebar-logo-text">{displayBrand}</span>
          )}
          <button
            className="btn btn-ghost btn-icon"
            onClick={toggleSidebar}
            style={{ marginLeft: effectiveCollapsed ? 0 : 'auto' }}
            aria-label={t('toggleSidebar')}
          >
            {effectiveCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>

        {/* Multi-Store Switcher */}
        {Boolean(activeStore.id) && (
          <StoreSwitcher
            activeStore={activeStore}
            stores={stores}
            collapsed={effectiveCollapsed}
          />
        )}

        {/* Navigation */}
        <nav className="sidebar-nav">
          {sections.map((section) => {
            const sectionItems = filteredItems.filter(
              (item) => item.section === section
            );
            if (sectionItems.length === 0) return null;

            return (
              <div key={section} className="sidebar-section">
                {!effectiveCollapsed && (
                  <div className="sidebar-section-title">
                    {t(section)}
                  </div>
                )}
                {sectionItems.map((item) => {
                  const isActive =
                    item.href === '/'
                      ? pathname === '/'
                      : pathname === item.href ||
                        pathname.startsWith(item.href + '/');
                  const reqFeature = getRequiredPlanFeatureForModule(item.key as ModuleKey);
                  const isPlanLocked = Boolean(reqFeature && !activeStore.planFeatures[reqFeature]);

                  return (
                    <Link
                      key={item.key}
                      href={item.href}
                      className={`sidebar-link${isActive ? ' active' : ''}`}
                      title={effectiveCollapsed ? t(item.key) : undefined}
                      onClick={() => setMobileOpen(false)}
                      style={isPlanLocked && !isActive ? { opacity: 0.72 } : undefined}
                    >
                      <span className="sidebar-link-icon">
                        <NavIcon navKey={item.key} size={17} />
                      </span>
                      {!effectiveCollapsed && (
                        <span>{t(item.key)}</span>
                      )}
                      {!effectiveCollapsed && isPlanLocked && (
                        <span
                          title={t('Requires Pro Plan', 'Pro Plan လိုအပ်သည်')}
                          style={{
                            marginLeft: 'auto',
                            display: 'inline-flex',
                            alignItems: 'center',
                            color: 'var(--primary)',
                          }}
                        >
                          <Lock size={13} strokeWidth={1.9} />
                        </span>
                      )}
                      {!effectiveCollapsed &&
                        !isPlanLocked &&
                        item.hasBadge &&
                        lowStockCount > 0 && (
                          <span className="sidebar-link-badge">
                            {lowStockCount}
                          </span>
                        )}
                    </Link>
                  );
                })}
              </div>
            );
          })}

          {(activeStore.isOwner ||
            hasModulePermission(activeStore.permissions, 'settings', 'view')) && (
            <div className="sidebar-section">
              {!effectiveCollapsed && (
                <div className="sidebar-section-title">
                  {t('Subscription', 'စာရင်းသွင်းမှု')}
                </div>
              )}
              <Link
                href="/billing"
                className={`sidebar-link${pathname === '/billing' || pathname.startsWith('/billing/') ? ' active' : ''}`}
                title={effectiveCollapsed ? t('Billing & Plan', 'Plan နှင့် ငွေပေးချေမှု') : undefined}
                onClick={() => setMobileOpen(false)}
              >
                <span className="sidebar-link-icon">
                  <CreditCard size={17} strokeWidth={1.75} />
                </span>
                {!effectiveCollapsed && (
                  <span>{t('Billing & Plan', 'Plan နှင့် ငွေပေးချေမှု')}</span>
                )}
              </Link>
            </div>
          )}

          {isPlatformAdmin && (
            <div className="sidebar-section">
              {!effectiveCollapsed && (
                <div className="sidebar-section-title">
                  {t('Platform', 'ပလက်ဖောင်း')}
                </div>
              )}
              <Link
                href="/admin"
                className={`sidebar-link${pathname === '/admin' || pathname.startsWith('/admin/') ? ' active' : ''}`}
                title={effectiveCollapsed ? t('Super Admin', 'ပလက်ဖောင်း စီမံခန့်ခွဲသူ') : undefined}
                onClick={() => setMobileOpen(false)}
              >
                <span className="sidebar-link-icon">
                  <Shield size={17} strokeWidth={1.75} />
                </span>
                {!effectiveCollapsed && (
                  <span>{t('Super Admin', 'ပလက်ဖောင်း စီမံခန့်ခွဲသူ')}</span>
                )}
              </Link>
            </div>
          )}
        </nav>

        {/* Curated Theme Accent Presets (Expanded Sidebar) */}
        {!effectiveCollapsed && (
          <div className="accent-swatch-bar" role="group" aria-label={t('Theme Color', 'အရောင်ရွေးရန်')}>
            <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500 }}>
              {t('Theme', 'အရောင်')}
            </span>
            <div className="accent-swatch-dots">
              {THEME_ACCENTS.map((preset) => {
                const label = language === 'mm' ? preset.labelMm : preset.labelEn;
                const isSelected = accent === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`accent-swatch${isSelected ? ' active' : ''}`}
                    style={{ backgroundColor: preset.swatch }}
                    onClick={() => setAccent(preset.id)}
                    title={label}
                    aria-label={label}
                    aria-pressed={isSelected}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Theme & Language Bar */}
        <div
          style={{
            padding: '0 10px',
            marginBottom: 'var(--space-sm)',
            display: 'flex',
            flexDirection: effectiveCollapsed ? 'column' : 'row',
            gap: 4,
          }}
        >
          <button
            className="btn btn-ghost btn-sm"
            onClick={toggleTheme}
            title={theme === 'dark' ? t('switchToLight') : t('switchToDark')}
            style={{
              flex: 1,
              justifyContent: effectiveCollapsed ? 'center' : 'flex-start',
              padding: '7px 10px',
              borderRadius: 'var(--radius-md)',
              gap: 8,
            }}
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            {!effectiveCollapsed && (
              <span>{theme === 'dark' ? t('lightMode') : t('darkMode')}</span>
            )}
          </button>
          <button
            className="btn btn-secondary btn-sm"
            onClick={toggleLanguage}
            title={language === 'en' ? t('switchToMyanmar') : t('switchToEnglish')}
            style={{
              padding: '6px 10px',
              fontWeight: 600,
              fontFamily: 'var(--font-mono)',
            }}
          >
            {language === 'en' ? 'MM' : 'EN'}
          </button>
        </div>

        {/* Footer */}
        <div className="sidebar-footer" ref={userMenuRef} style={{ position: 'relative' }}>
          {/* User Menu Popover */}
          {showUserMenu && (
            <div
              style={{
                position: 'absolute',
                bottom: effectiveCollapsed ? '8px' : '100%',
                left: effectiveCollapsed ? 'calc(100% + 8px)' : '10px',
                right: effectiveCollapsed ? 'auto' : '10px',
                minWidth: effectiveCollapsed ? '210px' : 'auto',
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-default)',
                borderRadius: 'var(--radius-lg)',
                boxShadow: 'var(--shadow-lg)',
                padding: 'var(--space-md)',
                marginBottom: effectiveCollapsed ? 0 : 'var(--space-sm)',
                zIndex: 'var(--z-dropdown)',
              }}
            >
              {/* User Info */}
              <div style={{ marginBottom: 'var(--space-md)', paddingBottom: 'var(--space-sm)', borderBottom: '1px solid var(--border-subtle)' }}>
                <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{userName}</div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>{userEmail}</div>
                <span className={`badge ${activeStore.isOwner || userRole === 'ADMIN' ? 'badge-primary' : userRole === 'MANAGER' ? 'badge-success' : 'badge-neutral'}`} style={{ marginTop: 6 }}>
                  {activeStore.roleName}
                </span>
              </div>
              {/* Accent Theme Presets (also reachable when sidebar is collapsed) */}
              <div style={{ marginBottom: 'var(--space-md)', paddingBottom: 'var(--space-sm)', borderBottom: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
                  {t('Theme Color', 'အရောင်ရွေးရန်')}
                </div>
                <div className="accent-swatch-dots" role="group" aria-label={t('Theme Color', 'အရောင်ရွေးရန်')}>
                  {THEME_ACCENTS.map((preset) => {
                    const label = language === 'mm' ? preset.labelMm : preset.labelEn;
                    const isSelected = accent === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        className={`accent-swatch${isSelected ? ' active' : ''}`}
                        style={{ backgroundColor: preset.swatch }}
                        onClick={() => setAccent(preset.id)}
                        title={label}
                        aria-label={label}
                        aria-pressed={isSelected}
                      />
                    );
                  })}
                </div>
              </div>
              {/* Sign Out Button */}
              <button
                className="btn btn-danger btn-sm"
                onClick={handleLogout}
                style={{
                  width: '100%',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                <LogOut size={14} />
                {t('signOut')}
              </button>
            </div>
          )}

          {/* Clickable User Area */}
          <div
            className="sidebar-user"
            onClick={() => setShowUserMenu(!showUserMenu)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter') setShowUserMenu(!showUserMenu); }}
            style={{ cursor: 'pointer' }}
          >
            <div className="sidebar-user-avatar">{getInitials(userName)}</div>
            {!effectiveCollapsed && (
              <div className="sidebar-user-info" style={{ flex: 1 }}>
                <div className="sidebar-user-name">{userName}</div>
                <div className="sidebar-user-role">{activeStore.roleName}</div>
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
