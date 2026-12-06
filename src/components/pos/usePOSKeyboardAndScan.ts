'use client';

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, type KeyboardEvent as ReactKeyboardEvent, type MutableRefObject, type RefObject } from 'react';
import { useCartStore } from '@/store/cartStore';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import {
  createHidWedgeBuffer,
  expandBarcodeLookupCandidates,
  normalizeScannedBarcode,
  playScanFeedbackTone,
} from '@/lib/barcodeScanner';
import type { ProductUnit } from '@/types';
import type { ReceiptData } from '@/components/pos/Receipt';

export interface POSCategory {
  id: string;
  name: string;
  nameMm: string | null;
  slug: string;
}

export interface POSProduct {
  id: string;
  name: string;
  nameMm: string | null;
  sellingPrice: number;
  costPrice?: number;
  stockQuantity: number;
  sku: string;
  barcode: string | null;
  unit: string;
  imageUrl: string | null;
  category: {
    id: string;
    name: string;
    nameMm: string | null;
  };
  productUnits?: ProductUnit[];
}

export type ScanLookupResult = 'added' | 'out_of_stock' | 'not_found';

interface UsePOSKeyboardAndScanParams {
  products: POSProduct[];
  searchQuery: string;
  setSearchQuery: (value: string) => void;
  selectedCategory: string | null;
  showOutOfStock: boolean;
  searchRef: RefObject<HTMLInputElement | null>;
  paymentProcessingRef: MutableRefObject<boolean>;
  showPayment: boolean;
  setShowPayment: (open: boolean) => void;
  setFocusPaymentCustomer: (focus: boolean) => void;
  showHeldBillsModal: boolean;
  setShowHeldBillsModal: (open: boolean) => void;
  showQueuedModal: boolean;
  setShowQueuedModal: (open: boolean) => void;
  showFailedQueueModal: boolean;
  setShowFailedQueueModal: (open: boolean) => void;
  showShortcutsModal: boolean;
  setShowShortcutsModal: (updater: boolean | ((prev: boolean) => boolean)) => void;
  receiptData: ReceiptData | null;
  canSell: boolean;
  canUsePromotions: boolean;
  refreshActivePromotions: () => Promise<void>;
  onNewSale: () => void;
}

export function usePOSKeyboardAndScan({
  products,
  searchQuery,
  setSearchQuery,
  selectedCategory,
  showOutOfStock,
  searchRef,
  paymentProcessingRef,
  showPayment,
  setShowPayment,
  setFocusPaymentCustomer,
  showHeldBillsModal,
  setShowHeldBillsModal,
  showQueuedModal,
  setShowQueuedModal,
  showFailedQueueModal,
  setShowFailedQueueModal,
  showShortcutsModal,
  setShowShortcutsModal,
  receiptData,
  canSell,
  canUsePromotions,
  refreshActivePromotions,
  onNewSale,
}: UsePOSKeyboardAndScanParams) {
  const { t } = useI18n();
  const { addToast } = useToast();
  const hidBufferRef = useRef(createHidWedgeBuffer({ maxInterKeyMs: 80, minLength: 4 }));

  // Defer grid filtering on rapid keystrokes while keeping input & Enter barcode scan instantaneous
  const deferredSearchQuery = useDeferredValue(searchQuery);

  // Pre-index barcodes and SKUs into O(1) Maps for instant hardware & camera scanning
  const barcodeIndex = useMemo(() => {
    const unitMap = new Map<string, { product: POSProduct; unit: ProductUnit }>();
    const productMap = new Map<string, POSProduct>();

    for (const product of products) {
      if (product.barcode) {
        productMap.set(product.barcode.toLowerCase(), product);
      }
      productMap.set(product.sku.toLowerCase(), product);
      if (product.productUnits) {
        for (const unit of product.productUnits) {
          if (unit.barcode) {
            unitMap.set(unit.barcode.toLowerCase(), { product, unit });
          }
        }
      }
    }
    return { unitMap, productMap };
  }, [products]);

  // Keep unavailable products available as an optional disabled view.
  const filteredProducts = useMemo(() => {
    const q = deferredSearchQuery.toLowerCase();
    return products.filter((product) => {
      if (!showOutOfStock && product.stockQuantity <= 0) return false;

      const matchesSearch =
        deferredSearchQuery === '' ||
        product.name.toLowerCase().includes(q) ||
        (product.nameMm && product.nameMm.includes(deferredSearchQuery)) ||
        product.sku.toLowerCase().includes(q) ||
        (product.barcode && product.barcode.toLowerCase().includes(q)) ||
        Boolean(
          product.productUnits?.some(
            (u) => u.barcode && u.barcode.toLowerCase().includes(q)
          )
        );

      const matchesCategory =
        selectedCategory === null || product.category.id === selectedCategory;

      return matchesSearch && matchesCategory;
    });
  }, [products, deferredSearchQuery, selectedCategory, showOutOfStock]);

  const addByScannedCode = useCallback(
    (rawCode: string): ScanLookupResult => {
      const candidates = expandBarcodeLookupCandidates(rawCode);
      if (candidates.length === 0) return 'not_found';

      // 1. O(1) lookup for alternate packaging unit barcodes first (including UPC-A/EAN-13 zero normalization)
      for (const candidate of candidates) {
        const unitEntry = barcodeIndex.unitMap.get(candidate);
        if (unitEntry) {
          const { product, unit: matchedUnit } = unitEntry;
          if (product.stockQuantity <= 0) {
            return 'out_of_stock';
          }
          const ok = useCartStore.getState().addItem(
            {
              id: product.id,
              name: product.name,
              nameMm: product.nameMm,
              sku: product.sku,
              barcode: product.barcode,
              categoryId: product.category.id,
              costPrice: product.costPrice,
              sellingPrice: product.sellingPrice,
              stockQuantity: product.stockQuantity,
              lowStockThreshold: 10,
              unit: product.unit,
              imageUrl: product.imageUrl,
              productUnits: product.productUnits,
              isActive: true,
              createdAt: '',
              updatedAt: '',
            },
            1,
            matchedUnit
          );
          return ok ? 'added' : 'out_of_stock';
        }
      }

      // 2. O(1) lookup for exact product barcode or SKU
      for (const candidate of candidates) {
        const exactProduct = barcodeIndex.productMap.get(candidate);
        if (exactProduct) {
          if (exactProduct.stockQuantity <= 0) {
            return 'out_of_stock';
          }
          const ok = useCartStore.getState().addItem({
            id: exactProduct.id,
            name: exactProduct.name,
            nameMm: exactProduct.nameMm,
            sku: exactProduct.sku,
            barcode: exactProduct.barcode,
            categoryId: exactProduct.category.id,
            costPrice: exactProduct.costPrice,
            sellingPrice: exactProduct.sellingPrice,
            stockQuantity: exactProduct.stockQuantity,
            lowStockThreshold: 10,
            unit: exactProduct.unit,
            imageUrl: exactProduct.imageUrl,
            productUnits: exactProduct.productUnits,
            isActive: true,
            createdAt: '',
            updatedAt: '',
          });
          return ok ? 'added' : 'out_of_stock';
        }
      }
      return 'not_found';
    },
    [barcodeIndex]
  );

  // Barcode / SKU Enter (or Tab suffix from hardware scanner) quick-scan handler
  const handleSearchKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLInputElement>) => {
      if (e.key !== 'Enter' && e.key !== 'Tab') return;
      const cleaned = normalizeScannedBarcode(searchQuery);
      if (!cleaned) return;

      const scanResult = addByScannedCode(cleaned);
      if (scanResult === 'added') {
        e.preventDefault();
        setSearchQuery('');
        playScanFeedbackTone('success');
      } else if (scanResult === 'out_of_stock') {
        e.preventDefault();
        setSearchQuery('');
        playScanFeedbackTone('error');
        addToast(
          t('Out of stock or maximum available stock reached', 'လက်ကျန်ပစ္စည်း မလုံလောက်ပါ'),
          'warning'
        );
      } else if (e.key === 'Enter' && cleaned.length >= 4 && !/\s/.test(cleaned) && filteredProducts.length === 0) {
        e.preventDefault();
        playScanFeedbackTone('error');
        addToast(
          `${t('Barcode not found', 'ဘားကုဒ်မတွေ့ပါ')}: ${cleaned}`,
          'warning'
        );
        // Select text so the next hardware scan overwrites instead of concatenating
        searchRef.current?.select();
      }
    },
    [addByScannedCode, searchQuery, setSearchQuery, filteredProducts.length, searchRef, addToast, t]
  );

  // Global POS keyboard shortcuts
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTypingField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'F2') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
        return;
      }
      if (e.key === 'F4') {
        e.preventDefault();
        if (showPayment || receiptData) return;
        const store = useCartStore.getState();
        if (store.items.length > 0) {
          store.holdCurrentBill();
          addToast(t('Bill held for later', 'ဘောင်ချာ ခေတ္တဆိုင်းငံ့ပြီးပါပြီ'), 'info');
        } else if (store.heldBills.length > 0) {
          setShowHeldBillsModal(true);
        }
        return;
      }
      if (e.key === 'F8') {
        e.preventDefault();
        if (!canSell) return;
        const items = useCartStore.getState().items;
        if (items.length > 0 && !showPayment && !receiptData) {
          if (canUsePromotions) {
            void refreshActivePromotions();
          }
          setFocusPaymentCustomer(true);
          setShowPayment(true);
        }
        return;
      }
      if (e.key === 'F9' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        if (!canSell) return;
        const items = useCartStore.getState().items;
        if (items.length > 0 && !showPayment && !receiptData) {
          if (canUsePromotions) {
            void refreshActivePromotions();
          }
          setFocusPaymentCustomer(false);
          setShowPayment(true);
        }
        return;
      }
      if (e.key === '?' && !isTypingField) {
        e.preventDefault();
        setShowShortcutsModal((prev) => !prev);
        return;
      }
      if (e.key === 'Escape') {
        hidBufferRef.current.reset();
        if (showShortcutsModal) {
          setShowShortcutsModal(false);
        } else if (showPayment) {
          if (paymentProcessingRef.current) return;
          setShowPayment(false);
          setFocusPaymentCustomer(false);
        } else if (showHeldBillsModal) {
          setShowHeldBillsModal(false);
        } else if (showQueuedModal) {
          setShowQueuedModal(false);
        } else if (showFailedQueueModal) {
          setShowFailedQueueModal(false);
        } else if (receiptData) {
          onNewSale();
        }
        return;
      }

      // Global USB / Bluetooth HID keyboard-wedge barcode scanner capture when search box is unfocused
      const hasOpenModal =
        showPayment ||
        Boolean(receiptData) ||
        showShortcutsModal ||
        showHeldBillsModal ||
        showQueuedModal ||
        showFailedQueueModal;

      if (!isTypingField && !hasOpenModal && canSell && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const wedgeEvent = hidBufferRef.current.feed(e.key, performance.now());
        if (wedgeEvent.action === 'scan') {
          e.preventDefault();
          const scanResult = addByScannedCode(wedgeEvent.code);
          if (scanResult === 'added') {
            playScanFeedbackTone('success');
          } else if (scanResult === 'out_of_stock') {
            playScanFeedbackTone('error');
            addToast(
              t('Out of stock or maximum available stock reached', 'လက်ကျန်ပစ္စည်း မလုံလောက်ပါ'),
              'warning'
            );
          } else {
            playScanFeedbackTone('error');
            addToast(`${t('Barcode not found', 'ဘားကုဒ်မတွေ့ပါ')}: ${wedgeEvent.code}`, 'warning');
          }
        }
      }
    },
    [
      addByScannedCode,
      searchRef,
      paymentProcessingRef,
      showPayment,
      setShowPayment,
      setFocusPaymentCustomer,
      showHeldBillsModal,
      setShowHeldBillsModal,
      showQueuedModal,
      setShowQueuedModal,
      showFailedQueueModal,
      setShowFailedQueueModal,
      showShortcutsModal,
      setShowShortcutsModal,
      receiptData,
      canSell,
      canUsePromotions,
      refreshActivePromotions,
      onNewSale,
      addToast,
      t,
    ]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  return {
    filteredProducts,
    addByScannedCode,
    handleSearchKeyDown,
  };
}
