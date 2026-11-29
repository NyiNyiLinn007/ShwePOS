'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// ============================================
// ShwePOS Business Settings Store
// Holds business profile + tax/currency/loyalty settings
// Scoped per activeStoreId so multi-store switches refresh immediately.
// ============================================

export interface BusinessSettings {
  businessName: string;
  businessNameMm: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  taxRate: number;
  currencySymbol: string;
  logo: string | null;
  receiptFooter: string | null;
  loyaltyEnabled: boolean;
  loyaltyEarnRate: number;
  loyaltyRedeemRate: number;
  mobileBankingQrUrl: string | null;
  mobileBankingName: string | null;
}

interface SettingsState extends BusinessSettings {
  storeId: string | null;
  loaded: boolean;
  lastSyncedAt: number | null;
  updateSettings: (settings: Partial<BusinessSettings>, storeId?: string | null) => void;
  setTaxRate: (rate: number) => void;
  setLoaded: (storeId?: string | null) => void;
  resetForStore: (storeId: string) => void;
}

const DEFAULT_SETTINGS: BusinessSettings = {
  businessName: 'ShwePOS',
  businessNameMm: 'ရွှေPOS',
  address: null,
  phone: null,
  email: null,
  taxRate: 0,
  currencySymbol: 'K',
  logo: null,
  receiptFooter: null,
  loyaltyEnabled: true,
  loyaltyEarnRate: 1000,
  loyaltyRedeemRate: 10,
  mobileBankingQrUrl: null,
  mobileBankingName: 'KBZPay / WavePay',
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      storeId: null,
      loaded: false,
      lastSyncedAt: null,

      updateSettings: (settings, storeId) =>
        set((state) => ({
          ...state,
          ...settings,
          ...(storeId !== undefined ? { storeId } : {}),
          lastSyncedAt: Date.now(),
        })),

      setTaxRate: (rate) => set({ taxRate: Math.max(0, Math.min(100, rate)) }),

      setLoaded: (storeId) =>
        set((state) => ({
          loaded: true,
          lastSyncedAt: Date.now(),
          ...(storeId !== undefined ? { storeId } : { storeId: state.storeId }),
        })),

      resetForStore: (storeId) =>
        set({
          ...DEFAULT_SETTINGS,
          storeId,
          loaded: false,
          lastSyncedAt: null,
        }),
    }),
    {
      name: 'shwepos-settings',
      partialize: (state) => ({
        storeId: state.storeId,
        businessName: state.businessName,
        businessNameMm: state.businessNameMm,
        address: state.address,
        phone: state.phone,
        email: state.email,
        taxRate: state.taxRate,
        currencySymbol: state.currencySymbol,
        logo: state.logo,
        receiptFooter: state.receiptFooter,
        loyaltyEnabled: state.loyaltyEnabled,
        loyaltyEarnRate: state.loyaltyEarnRate,
        loyaltyRedeemRate: state.loyaltyRedeemRate,
        mobileBankingQrUrl: state.mobileBankingQrUrl,
        mobileBankingName: state.mobileBankingName,
      }),
    }
  )
);
