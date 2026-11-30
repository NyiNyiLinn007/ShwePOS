export interface CustomerDisplayLine {
  name: string;
  nameMm?: string | null;
  quantity: number;
  unit: string;
  unitPrice: number;
  lineTotal: number;
}

export interface CustomerDisplayPayload {
  mode: 'IDLE' | 'CART' | 'PAYMENT_QR' | 'COMPLETED';
  businessName: string;
  businessNameMm?: string | null;
  logo?: string | null;
  items: CustomerDisplayLine[];
  subtotal: number;
  discountAmount: number;
  promoLabel?: string | null;
  taxAmount: number;
  grandTotal: number;
  qrUrl?: string | null;
  qrLabel?: string | null;
  qrPayableAmount?: number;
  paidAmount?: number;
  dueAmount?: number;
  changeAmount?: number;
  invoiceNumber?: string;
  updatedAt: number;
}

const ACTIVE_STORE_KEY = 'shwepos-active-store-id';
const BASE_CHANNEL_NAME = 'shwepos-customer-display-v1';
const BASE_STORAGE_KEY = 'shwepos-customer-display-snapshot';

export function setActiveCustomerDisplayStoreId(storeId: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ACTIVE_STORE_KEY, storeId);
  } catch {
    // ignore storage errors
  }
}

export function clearCustomerDisplayStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(ACTIVE_STORE_KEY);
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(BASE_STORAGE_KEY)) toRemove.push(key);
    }
    for (const key of toRemove) localStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

function getScopedKeys(storeId?: string): { channelName: string; storageKey: string } {
  let effectiveId = storeId;
  if (!effectiveId && typeof window !== 'undefined') {
    try {
      effectiveId = localStorage.getItem(ACTIVE_STORE_KEY) || undefined;
    } catch {
      effectiveId = undefined;
    }
  }
  const suffix = effectiveId ? `:${effectiveId}` : '';
  return {
    channelName: `${BASE_CHANNEL_NAME}${suffix}`,
    storageKey: `${BASE_STORAGE_KEY}${suffix}`,
  };
}

export function broadcastCustomerDisplay(
  payload: CustomerDisplayPayload,
  storeId?: string
): void {
  if (typeof window === 'undefined') return;
  const { channelName, storageKey } = getScopedKeys(storeId);
  try {
    localStorage.setItem(storageKey, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(channelName);
      ch.postMessage(payload);
      ch.close();
    }
  } catch {
    // fallback handled by localStorage storage event
  }
}

export function readCustomerDisplaySnapshot(storeId?: string): CustomerDisplayPayload | null {
  if (typeof window === 'undefined') return null;
  const { storageKey } = getScopedKeys(storeId);
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    return JSON.parse(raw) as CustomerDisplayPayload;
  } catch {
    return null;
  }
}

export function subscribeCustomerDisplay(
  onUpdate: (payload: CustomerDisplayPayload) => void,
  storeId?: string
): () => void {
  if (typeof window === 'undefined') return () => {};
  const { channelName, storageKey } = getScopedKeys(storeId);

  let ch: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    ch = new BroadcastChannel(channelName);
    ch.onmessage = (event) => {
      if (event.data && typeof event.data === 'object') {
        onUpdate(event.data as CustomerDisplayPayload);
      }
    };
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === storageKey && event.newValue) {
      try {
        onUpdate(JSON.parse(event.newValue) as CustomerDisplayPayload);
      } catch {
        // ignore malformed json
      }
    }
  };
  window.addEventListener('storage', handleStorage);

  return () => {
    ch?.close();
    window.removeEventListener('storage', handleStorage);
  };
}
