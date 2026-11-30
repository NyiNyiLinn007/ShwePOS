'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface QueuedSalePayload {
  clientSaleId: string;
  queuedAt: string;
  lastError?: string | null;
  payload: Record<string, unknown>;
  previewReceipt: {
    invoiceNumber: string;
    createdAt: string;
    cashierName: string;
    items: Array<{
      name: string;
      quantity: number;
      unit?: string;
      unitPrice: number;
      discount?: number;
      total: number;
    }>;
    subtotal: number;
    discountAmount: number;
    taxAmount: number;
    totalAmount: number;
    paymentMethod: string;
    paidAmount: number;
    dueAmount?: number;
    changeAmount: number;
    pointsRedeemed?: number;
    payments?: Array<{ method: string; amount: number; reference?: string | null }>;
    customerName?: string | null;
  };
}

export interface FailedQueuedSale extends QueuedSalePayload {
  errorMessage: string;
  failedAt: string;
}

export interface SyncQueueResult {
  synced: number;
  failed: number;
  authRequired: boolean;
  lastError: string | null;
}

interface OfflineQueueState {
  storeId: string | null;
  scopeKey: string | null;
  queuedSales: QueuedSalePayload[];
  failedSales: FailedQueuedSale[];
  isSyncing: boolean;
  syncStoreScope: (storeId: string, userId?: string) => void;
  detachOnLogout: () => void;
  enqueueSale: (sale: QueuedSalePayload) => void;
  removeQueuedSale: (clientSaleId: string) => void;
  retryFailedSale: (clientSaleId: string) => void;
  discardFailedSale: (clientSaleId: string) => void;
  syncAllQueuedSales: () => Promise<SyncQueueResult>;
}

const STORE_QUEUE_PREFIX = 'shwepos-offline-queue-store:';

function readStoreQueueBucket(storeId: string): {
  queuedSales: QueuedSalePayload[];
  failedSales: FailedQueuedSale[];
} {
  if (typeof window === 'undefined') return { queuedSales: [], failedSales: [] };
  try {
    const raw = window.localStorage.getItem(`${STORE_QUEUE_PREFIX}${storeId}`);
    if (!raw) return { queuedSales: [], failedSales: [] };
    const parsed = JSON.parse(raw) as {
      queuedSales?: QueuedSalePayload[];
      failedSales?: FailedQueuedSale[];
    };
    return {
      queuedSales: Array.isArray(parsed.queuedSales) ? parsed.queuedSales : [],
      failedSales: Array.isArray(parsed.failedSales) ? parsed.failedSales : [],
    };
  } catch {
    return { queuedSales: [], failedSales: [] };
  }
}

function syncStoreQueueBucket(
  scopeKey: string | null | undefined,
  queuedSales: QueuedSalePayload[],
  failedSales: FailedQueuedSale[]
) {
  if (!scopeKey || typeof window === 'undefined') return;
  try {
    if (queuedSales.length === 0 && failedSales.length === 0) {
      window.localStorage.removeItem(`${STORE_QUEUE_PREFIX}${scopeKey}`);
    } else {
      window.localStorage.setItem(
        `${STORE_QUEUE_PREFIX}${scopeKey}`,
        JSON.stringify({ queuedSales, failedSales })
      );
    }
  } catch {
    // ignore quota errors
  }
}

export const useOfflineQueueStore = create<OfflineQueueState>()(
  persist(
    (set, get) => ({
      storeId: null,
      scopeKey: null,
      queuedSales: [],
      failedSales: [],
      isSyncing: false,

      syncStoreScope: (nextStoreId: string, userId?: string) => {
        const nextScopeKey = userId ? `${nextStoreId}:${userId}` : nextStoreId;
        const state = get();
        const prevScopeKey = state.scopeKey ?? state.storeId;
        if (prevScopeKey === nextScopeKey && state.storeId === nextStoreId) return;

        if (prevScopeKey && prevScopeKey !== nextScopeKey) {
          // Persist or clear previous store/user offline queue bucket cleanly (C-4)
          syncStoreQueueBucket(prevScopeKey, state.queuedSales, state.failedSales);
          const nextBucket = readStoreQueueBucket(nextScopeKey);
          set({
            storeId: nextStoreId,
            scopeKey: nextScopeKey,
            queuedSales: nextBucket.queuedSales,
            failedSales: nextBucket.failedSales,
          });
        } else if (!prevScopeKey) {
          // On fresh hydration/login, always load only this store+user's own bucket
          // and never adopt residual unscoped in-memory items from a prior session (H-10)
          const nextBucket = readStoreQueueBucket(nextScopeKey);
          set({
            storeId: nextStoreId,
            scopeKey: nextScopeKey,
            queuedSales: nextBucket.queuedSales,
            failedSales: nextBucket.failedSales,
          });
        } else {
          syncStoreQueueBucket(nextScopeKey, state.queuedSales, state.failedSales);
          set({ storeId: nextStoreId, scopeKey: nextScopeKey });
        }
      },

      detachOnLogout: () => {
        const state = get();
        const prevScopeKey = state.scopeKey ?? state.storeId;
        if (prevScopeKey) {
          syncStoreQueueBucket(prevScopeKey, state.queuedSales, state.failedSales);
        }
        set({
          storeId: null,
          scopeKey: null,
          queuedSales: [],
          failedSales: [],
          isSyncing: false,
        });
      },

      enqueueSale: (sale) => {
        set((state) => {
          if (state.queuedSales.some((q) => q.clientSaleId === sale.clientSaleId)) {
            return state;
          }
          const nextQueued = [...state.queuedSales, sale];
          syncStoreQueueBucket(state.scopeKey ?? state.storeId, nextQueued, state.failedSales);
          return { queuedSales: nextQueued };
        });
      },

      removeQueuedSale: (clientSaleId) => {
        set((state) => {
          const nextQueued = state.queuedSales.filter((q) => q.clientSaleId !== clientSaleId);
          syncStoreQueueBucket(state.scopeKey ?? state.storeId, nextQueued, state.failedSales);
          return { queuedSales: nextQueued };
        });
      },

      retryFailedSale: (clientSaleId) => {
        set((state) => {
          const target = state.failedSales.find((f) => f.clientSaleId === clientSaleId);
          if (!target) return state;
          const { errorMessage: _err, failedAt: _at, ...rest } = target;
          const nextFailed = state.failedSales.filter((f) => f.clientSaleId !== clientSaleId);
          const nextQueued = [...state.queuedSales, rest];
          syncStoreQueueBucket(state.scopeKey ?? state.storeId, nextQueued, nextFailed);
          return {
            failedSales: nextFailed,
            queuedSales: nextQueued,
          };
        });
      },

      discardFailedSale: (clientSaleId) => {
        set((state) => {
          const nextFailed = state.failedSales.filter((f) => f.clientSaleId !== clientSaleId);
          syncStoreQueueBucket(state.scopeKey ?? state.storeId, state.queuedSales, nextFailed);
          return { failedSales: nextFailed };
        });
      },

      syncAllQueuedSales: async () => {
        const state = get();
        if (state.isSyncing || state.queuedSales.length === 0) {
          return { synced: 0, failed: 0, authRequired: false, lastError: null };
        }
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          return {
            synced: 0,
            failed: state.queuedSales.length,
            authRequired: false,
            lastError: 'Device is offline',
          };
        }

        const syncScopeKey = state.scopeKey ?? state.storeId;
        const syncStoreId = state.storeId;

        const mutateSyncScope = (
          updater: (curr: {
            queuedSales: QueuedSalePayload[];
            failedSales: FailedQueuedSale[];
          }) => {
            queuedSales: QueuedSalePayload[];
            failedSales: FailedQueuedSale[];
          }
        ): boolean => {
          const current = get();
          const currentScopeKey = current.scopeKey ?? current.storeId;
          if (syncScopeKey && currentScopeKey === syncScopeKey) {
            const next = updater({
              queuedSales: current.queuedSales,
              failedSales: current.failedSales,
            });
            syncStoreQueueBucket(syncScopeKey, next.queuedSales, next.failedSales);
            set({ queuedSales: next.queuedSales, failedSales: next.failedSales });
            return true;
          }
          // Active user logged out or switched store mid-flight — persist directly to the
          // originating scope bucket without polluting the active Zustand state (H-10)
          if (syncScopeKey) {
            const savedBucket = readStoreQueueBucket(syncScopeKey);
            const next = updater(savedBucket);
            syncStoreQueueBucket(syncScopeKey, next.queuedSales, next.failedSales);
          }
          return false;
        };

        set({ isSyncing: true });
        let synced = 0;
        let failed = 0;
        let authRequired = false;
        let lastError: string | null = null;

        try {
          for (const item of [...state.queuedSales]) {
            const liveScopeKey = get().scopeKey ?? get().storeId;
            if (syncScopeKey && liveScopeKey !== syncScopeKey) {
              break;
            }
            try {
              const payloadWithStore =
                syncStoreId && !item.payload.expectedStoreId
                  ? { ...item.payload, expectedStoreId: syncStoreId }
                  : item.payload;
              const res = await fetch('/api/sales', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payloadWithStore),
              });
              const contentType = res.headers.get('content-type') || '';
              if (res.redirected || (res.ok && !contentType.includes('application/json'))) {
                // Redirected to /login HTML or non-JSON response — NEVER delete queued sales
                authRequired = true;
                lastError = 'Session expired. Please sign in again.';
                failed += 1;
                break;
              }
              if (res.ok) {
                const stillActive = mutateSyncScope((curr) => ({
                  queuedSales: curr.queuedSales.filter((q) => q.clientSaleId !== item.clientSaleId),
                  failedSales: curr.failedSales,
                }));
                synced += 1;
                if (!stillActive) break;
              } else {
                let errMsg = `HTTP ${res.status}`;
                let errCode = '';
                try {
                  const errBody = await res.json();
                  if (errBody?.error) errMsg = String(errBody.error);
                  if (errBody?.code) errCode = String(errBody.code);
                } catch {
                  // keep HTTP status fallback
                }
                lastError = errMsg;

                const isPermanentConflict =
                  res.status === 409 &&
                  errCode !== 'STORE_MISMATCH' &&
                  (errCode === 'ORDER_TOTAL_CHANGED' ||
                    errCode === 'CLIENT_SALE_ID_CONFLICT' ||
                    /quotation/i.test(errMsg) ||
                    /order total changed/i.test(errMsg) ||
                    /usage limit/i.test(errMsg));

                if (res.status === 401) {
                  // Session expired — KEEP in queue and pause sync until user re-authenticates
                  authRequired = true;
                  failed += 1;
                  break;
                } else if (res.status === 403) {
                  // Non-auth 403 (plan quota, plan feature lock, role/capability denial):
                  // NEVER misclassify as session expired; record lastError and avoid head-of-line blocking valid bills
                  if (errCode === 'PLAN_LIMIT_REACHED') {
                    mutateSyncScope((curr) => ({
                      queuedSales: curr.queuedSales.map((q) =>
                        q.clientSaleId === item.clientSaleId ? { ...q, lastError: errMsg } : q
                      ),
                      failedSales: curr.failedSales,
                    }));
                    failed += 1;
                    break;
                  }
                  if (errCode === 'CAPABILITY_DENIED' || errCode === 'ROLE_PERMISSION_DENIED') {
                    const stillActive = mutateSyncScope((curr) => ({
                      queuedSales: curr.queuedSales.filter(
                        (q) => q.clientSaleId !== item.clientSaleId
                      ),
                      failedSales: [
                        {
                          ...item,
                          lastError: errMsg,
                          errorMessage: errMsg,
                          failedAt: new Date().toISOString(),
                        },
                        ...curr.failedSales.filter((f) => f.clientSaleId !== item.clientSaleId),
                      ].slice(0, 50),
                    }));
                    failed += 1;
                    if (!stillActive) break;
                    continue;
                  }
                  // PLAN_FEATURE_LOCKED or store-specific 403 — keep safely in queue with error message and continue syncing other bills
                  const stillActive = mutateSyncScope((curr) => ({
                    queuedSales: curr.queuedSales.map((q) =>
                      q.clientSaleId === item.clientSaleId ? { ...q, lastError: errMsg } : q
                    ),
                    failedSales: curr.failedSales,
                  }));
                  failed += 1;
                  if (!stillActive) break;
                  continue;
                } else if (
                  errCode === 'STORE_MISMATCH' ||
                  (res.status === 409 && !isPermanentConflict) ||
                  res.status === 429 ||
                  res.status >= 500
                ) {
                  // Recoverable conflict (store switched in another tab / open shift required / stock restock / transient 5xx)
                  // KEEP in queuedSales and record lastError so user can inspect, resolve, retry, or discard
                  const stillActive = mutateSyncScope((curr) => ({
                    queuedSales: curr.queuedSales.map((q) =>
                      q.clientSaleId === item.clientSaleId ? { ...q, lastError: errMsg } : q
                    ),
                    failedSales: curr.failedSales,
                  }));
                  failed += 1;
                  if (!stillActive || errCode === 'STORE_MISMATCH') {
                    break;
                  }
                } else {
                  // 400/422 validation or permanent 409 conflict — move to persistent failedSales review list
                  const stillActive = mutateSyncScope((curr) => ({
                    queuedSales: curr.queuedSales.filter(
                      (q) => q.clientSaleId !== item.clientSaleId
                    ),
                    failedSales: [
                      {
                        ...item,
                        lastError: errMsg,
                        errorMessage: errMsg,
                        failedAt: new Date().toISOString(),
                      },
                      ...curr.failedSales.filter((f) => f.clientSaleId !== item.clientSaleId),
                    ].slice(0, 50),
                  }));
                  failed += 1;
                  if (!stillActive) break;
                }
              }
            } catch {
              failed += 1;
              lastError = 'Network error during sync';
            }
          }
        } finally {
          const latest = get();
          const latestScopeKey = latest.scopeKey ?? latest.storeId;
          if (syncScopeKey && latestScopeKey === syncScopeKey) {
            syncStoreQueueBucket(syncScopeKey, latest.queuedSales, latest.failedSales);
          }
          set({ isSyncing: false });
        }

        return { synced, failed, authRequired, lastError };
      },
    }),
    {
      name: 'shwepos-offline-sales-queue',
      partialize: (state) => ({
        storeId: state.storeId,
        scopeKey: state.scopeKey,
        queuedSales: state.queuedSales,
        failedSales: state.failedSales,
      }),
    }
  )
);
