'use client';

import { useEffect } from 'react';
import { useSettingsStore } from '@/store/settingsStore';
import { useCartStore } from '@/store/cartStore';
import { useOfflineQueueStore } from '@/store/offlineQueueStore';
import { setActiveCustomerDisplayStoreId } from '@/lib/customerDisplayChannel';

/**
 * Fetches business settings from API on mount and syncs all client stores
 * (settings, POS cart, offline sale queue, customer display channel) to activeStoreId.
 */
const SETTINGS_FRESH_MS = 5 * 60 * 1000;

export function SettingsInitializer({
  activeStoreId,
  activeUserId,
}: {
  activeStoreId?: string;
  activeUserId?: string;
}) {
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const setLoaded = useSettingsStore((s) => s.setLoaded);
  const resetForStore = useSettingsStore((s) => s.resetForStore);

  useEffect(() => {
    if (!activeStoreId) {
      return;
    }

    setActiveCustomerDisplayStoreId(activeStoreId);
    useCartStore.getState().syncStoreScope(activeStoreId, activeUserId);
    useOfflineQueueStore.getState().syncStoreScope(activeStoreId, activeUserId);

    const { loaded, lastSyncedAt, storeId: cachedStoreId } = useSettingsStore.getState();
    const storeChanged = Boolean(activeStoreId && cachedStoreId && cachedStoreId !== activeStoreId);

    if (storeChanged && activeStoreId) {
      resetForStore(activeStoreId);
    } else if (
      loaded &&
      lastSyncedAt &&
      (!activeStoreId || cachedStoreId === activeStoreId) &&
      Date.now() - lastSyncedAt < SETTINGS_FRESH_MS
    ) {
      return;
    }

    const fetchSettings = async () => {
      try {
        const res = await fetch('/api/settings', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          updateSettings(
            {
              businessName: data.businessName ?? 'ShwePOS',
              businessNameMm: data.businessNameMm ?? null,
              address: data.address ?? null,
              phone: data.phone ?? null,
              email: data.email ?? null,
              taxRate: data.taxRate ?? 0,
              currencySymbol: data.currencySymbol ?? 'K',
              logo: data.logo ?? null,
              receiptFooter: data.receiptFooter ?? null,
              loyaltyEnabled: data.loyaltyEnabled ?? true,
              loyaltyEarnRate: Number(data.loyaltyEarnRate ?? 1000),
              loyaltyRedeemRate: Number(data.loyaltyRedeemRate ?? 10),
              mobileBankingQrUrl: data.mobileBankingQrUrl ?? null,
              mobileBankingName: data.mobileBankingName ?? 'KBZPay / WavePay',
            },
            activeStoreId ?? null
          );
          setLoaded(activeStoreId ?? null);
        }
      } catch {
        // Settings will use cached values from localStorage
      }
    };

    void fetchSettings();
  }, [activeStoreId, activeUserId]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}
