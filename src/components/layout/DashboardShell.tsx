'use client';

import { useEffect, useCallback, useRef } from 'react';
import { SessionProvider, signOut } from 'next-auth/react';
import Sidebar from '@/components/layout/Sidebar';
import { SubscriptionBanner } from '@/components/plan/SubscriptionBanner';
import { OnboardingModal } from '@/components/onboarding/OnboardingModal';
import { SettingsInitializer } from '@/components/SettingsInitializer';
import { useRefreshOnFocus } from '@/hooks/useRefreshOnFocus';
import { useCartStore } from '@/store/cartStore';
import { useOfflineQueueStore } from '@/store/offlineQueueStore';
import { useSettingsStore, type BusinessSettings } from '@/store/settingsStore';
import { clearCustomerDisplayStorage } from '@/lib/customerDisplayChannel';
import type { VerifiedPageSession } from '@/lib/pageAuth';

const SESSION_CHECK_THROTTLE_MS = 30_000;

async function cleanupClientStateBeforeForcedSignOut() {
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
  try {
    await fetch('/api/auth/signout-cleanup', { method: 'POST' });
  } catch {
    // ignore network errors
  }
}

interface DashboardShellProps {
  session: VerifiedPageSession;
  initialSettings?: BusinessSettings | null;
  announcement?: {
    en: string | null;
    mm: string | null;
  };
  maintenanceMode?: boolean;
  children: React.ReactNode;
}

function DashboardShellInner({
  session,
  initialSettings,
  announcement,
  maintenanceMode = false,
  children,
}: DashboardShellProps) {
  const lastValidateRef = useRef<number>(Date.now());

  // Auto-refresh server data when tab regains visibility/focus (debounced 30s)
  useRefreshOnFocus();

  // Single-session enforcement: validate sessionVersion when tab regains focus
  const validateSession = useCallback(async () => {
    const now = Date.now();
    if (now - lastValidateRef.current < SESSION_CHECK_THROTTLE_MS) return;
    lastValidateRef.current = now;
    try {
      const res = await fetch('/api/auth/validate-session');
      if (res.status === 401) {
        await cleanupClientStateBeforeForcedSignOut();
        await signOut({ redirectTo: '/login?reason=session_expired' });
      } else if (res.status === 403) {
        await cleanupClientStateBeforeForcedSignOut();
        await signOut({ redirectTo: '/login?reason=store_suspended' });
      }
    } catch {
      // Network error — ignore, will retry on next focus
    }
  }, []);

  useEffect(() => {
    const handleFocus = () => {
      void validateSession();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void validateSession();
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [validateSession]);

  return (
    <div className="app-layout">
      <SettingsInitializer
        activeStoreId={session.user.storeId}
        activeUserId={session.user.id}
        initialSettings={initialSettings}
      />
      <Sidebar
        userName={session.user.name}
        userRole={session.user.role}
        userEmail={session.user.email}
        isPlatformAdmin={session.user.isPlatformAdmin}
        activeStore={session.user.store}
        stores={session.user.stores}
      />
      <main className="main-content">
        <SubscriptionBanner
          activeStore={session.user.store}
          announcement={announcement}
          maintenanceMode={maintenanceMode}
          isPlatformAdmin={session.user.isPlatformAdmin}
        />
        {Boolean(session.user.storeId) && <OnboardingModal activeStore={session.user.store} />}
        {children}
      </main>
    </div>
  );
}

export function DashboardShell({
  session,
  initialSettings,
  announcement,
  maintenanceMode = false,
  children,
}: DashboardShellProps) {
  return (
    <SessionProvider session={session} refetchOnWindowFocus={false}>
      <DashboardShellInner
        session={session}
        initialSettings={initialSettings}
        announcement={announcement}
        maintenanceMode={maintenanceMode}
      >
        {children}
      </DashboardShellInner>
    </SessionProvider>
  );
}
