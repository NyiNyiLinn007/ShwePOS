'use client';

import { useEffect } from 'react';
import { useSettingsStore, type BusinessSettings } from '@/store/settingsStore';
import { useCartStore } from '@/store/cartStore';
import { useOfflineQueueStore } from '@/store/offlineQueueStore';
import { setActiveCustomerDisplayStoreId } from '@/lib/customerDisplayChannel';

/**
 * Hydrates permission-scoped business settings from server-rendered props and syncs
 * client stores (settings, POS cart, offline sale queue, customer display channel) to activeStoreId.
 */
export function SettingsInitializer({
  activeStoreId,
  activeUserId,
  initialSettings,
}: {
  activeStoreId?: string;
  activeUserId?: string;
  initialSettings?: BusinessSettings | null;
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

    const { storeId: cachedStoreId } = useSettingsStore.getState();
    const storeChanged = Boolean(activeStoreId && cachedStoreId && cachedStoreId !== activeStoreId);

    if (storeChanged) {
      resetForStore(activeStoreId);
    }

    if (initialSettings) {
      updateSettings(initialSettings, activeStoreId);
      setLoaded(activeStoreId);
    }
  }, [activeStoreId, activeUserId, initialSettings]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}
