'use client';

import { useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { useCartStore } from '@/store/cartStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useOfflineQueueStore } from '@/store/offlineQueueStore';
import { useToast } from '@/contexts/ToastContext';
import { useI18n } from '@/lib/i18n';
import { formatQuantity } from '@/lib/utils';
import type { EvaluablePromotion } from '@/lib/promotionEngine';
import ProductGrid from '@/components/pos/ProductGrid';
import Cart from '@/components/pos/Cart';
import PaymentModal, { type SaleResponse } from '@/components/pos/PaymentModal';
import Receipt, { type ReceiptData } from '@/components/pos/Receipt';
import { POSToolbar } from '@/components/pos/POSToolbar';
import { POSQueueModals } from '@/components/pos/POSQueueModals';
import { usePOSSessionSync } from '@/components/pos/usePOSSessionSync';
import { usePOSCustomerDisplaySync } from '@/components/pos/usePOSCustomerDisplaySync';
import {
  usePOSKeyboardAndScan,
  type POSCategory,
  type POSProduct,
} from '@/components/pos/usePOSKeyboardAndScan';

const CameraBarcodeModal = dynamic(
  () => import('@/components/ui/CameraBarcodeModal').then((m) => m.CameraBarcodeModal),
  { ssr: false }
);
const KeyboardShortcutsModal = dynamic(
  () => import('@/components/pos/KeyboardShortcutsModal').then((m) => m.KeyboardShortcutsModal),
  { ssr: false }
);

interface POSClientProps {
  storeId: string;
  initialProducts: POSProduct[];
  initialCategories: POSCategory[];
  initialPromotions?: EvaluablePromotion[];
  taxRate: number;
  loyaltySettings?: {
    loyaltyEnabled: boolean;
    loyaltyEarnRate: number;
    loyaltyRedeemRate: number;
  };
  canUseOfflineQueue?: boolean;
  canUseCreditLedger?: boolean;
  canUseLoyaltyPoints?: boolean;
  canUsePromotions?: boolean;
  canUseQuotations?: boolean;
  canUseCustomerDisplay?: boolean;
  canSell?: boolean;
  canOverridePrice?: boolean;
}

export default function POSClient({
  storeId,
  initialProducts,
  initialCategories,
  initialPromotions = [],
  taxRate,
  loyaltySettings,
  canUseOfflineQueue = true,
  canUseCreditLedger = true,
  canUseLoyaltyPoints = true,
  canUsePromotions = true,
  canUseQuotations = true,
  canUseCustomerDisplay = true,
  canSell = true,
  canOverridePrice = true,
}: POSClientProps) {
  const router = useRouter();
  const { addToast } = useToast();
  const { language, t } = useI18n();

  const [searchQuery, setSearchQuery] = useState('');
  const [showOutOfStock, setShowOutOfStock] = useState(false);
  const [showMobileCart, setShowMobileCart] = useState(false);
  const [showHeldBillsModal, setShowHeldBillsModal] = useState(false);
  const [showQueuedModal, setShowQueuedModal] = useState(false);
  const [showFailedQueueModal, setShowFailedQueueModal] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [showPayment, setShowPayment] = useState(false);
  const [focusPaymentCustomer, setFocusPaymentCustomer] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showCameraScanner, setShowCameraScanner] = useState(false);
  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const paymentProcessingRef = useRef(false);

  const {
    products,
    activePromotions,
    isOnline,
    hasOpenShift,
    refreshActivePromotions,
    handleRunQueueSync,
    commitSaleLocally,
  } = usePOSSessionSync({
    storeId,
    initialProducts,
    initialPromotions,
    loyaltySettings,
  });

  const cartItems = useCartStore((s) => s.items);
  const cartDiscount = useCartStore((s) => s.discount);
  const cartDiscountType = useCartStore((s) => s.discountType);
  const cartPromoCode = useCartStore((s) => s.promoCode);
  const activeQuotationId = useCartStore((s) => s.activeQuotationId);
  const cartItemCount = useCartStore((s) => s.getItemCount());
  const heldBills = useCartStore((s) => s.heldBills);
  const resumeHeldBill = useCartStore((s) => s.resumeHeldBill);
  const removeHeldBill = useCartStore((s) => s.removeHeldBill);

  const queuedSales = useOfflineQueueStore((s) => s.queuedSales);
  const failedSales = useOfflineQueueStore((s) => s.failedSales);
  const isSyncing = useOfflineQueueStore((s) => s.isSyncing);
  const removeQueuedSale = useOfflineQueueStore((s) => s.removeQueuedSale);
  const retryFailedSale = useOfflineQueueStore((s) => s.retryFailedSale);
  const discardFailedSale = useOfflineQueueStore((s) => s.discardFailedSale);

  const businessName = useSettingsStore((s) => s.businessName);
  const businessNameMm = useSettingsStore((s) => s.businessNameMm);
  const businessLogo = useSettingsStore((s) => s.logo);

  const handleNewSale = useCallback(() => {
    setReceiptData(null);
    setSearchQuery('');
    setSelectedCategory(null);
  }, []);

  usePOSCustomerDisplaySync({
    storeId,
    cartItems,
    cartDiscount,
    cartDiscountType,
    cartPromoCode,
    activeQuotationId,
    activePromotions,
    canUsePromotions,
    canUseQuotations,
    canUseCustomerDisplay,
    taxRate,
    receiptData,
    showPayment,
    businessName,
    businessNameMm,
    businessLogo,
    language,
  });

  const { filteredProducts, addByScannedCode, handleSearchKeyDown } = usePOSKeyboardAndScan({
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
    onNewSale: handleNewSale,
  });

  const handlePaymentSuccess = (saleData: SaleResponse) => {
    paymentProcessingRef.current = false;
    setShowPayment(false);
    setFocusPaymentCustomer(false);
    setReceiptData(commitSaleLocally(saleData));
  };

  return (
    <div className="pos-layout">
      {/* LEFT: Products Area */}
      <div className="pos-products">
        <POSToolbar
          businessName={businessName}
          searchRef={searchRef}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSearchKeyDown={handleSearchKeyDown}
          isOnline={isOnline}
          canUseOfflineQueue={canUseOfflineQueue}
          queuedCount={queuedSales.length}
          isSyncing={isSyncing}
          failedCount={failedSales.length}
          heldCount={heldBills.length}
          canUseCustomerDisplay={canUseCustomerDisplay}
          showOutOfStock={showOutOfStock}
          onToggleOutOfStock={() => setShowOutOfStock((visible) => !visible)}
          hasOpenShift={hasOpenShift}
          categories={initialCategories}
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
          onExitPos={() => router.push('/')}
          onOpenShifts={() => router.push('/shifts')}
          onOpenQueued={() => setShowQueuedModal(true)}
          onOpenFailedQueue={() => setShowFailedQueueModal(true)}
          onOpenHeldBills={() => setShowHeldBillsModal(true)}
          onOpenCameraScanner={() => setShowCameraScanner(true)}
          onOpenCustomerDisplay={() => {
            if (!canUseCustomerDisplay) {
              addToast(
                t(
                  'Customer Display requires the Pro plan',
                  'ဖောက်သည်မျက်နှာပြင်အတွက် Pro Plan လိုအပ်ပါသည်'
                ),
                'warning'
              );
              return;
            }
            window.open('/pos/display', 'shwepos-customer-display', 'width=1024,height=768');
          }}
          onOpenShortcuts={() => setShowShortcutsModal(true)}
        />

        {/* Product Grid */}
        <ProductGrid products={filteredProducts} />
      </div>

      {/* RIGHT: Cart Panel */}
      {showMobileCart && (
        <button
          className="pos-cart-backdrop"
          type="button"
          onClick={() => setShowMobileCart(false)}
          aria-label={t('close')}
        />
      )}
      <Cart
        onOpenPayment={() => {
          if (!canSell) {
            addToast(
              t(
                'Your role does not permit completing POS sales',
                'သင့်ရာထူးသည် အရောင်းပြီးစီးခွင့် မရှိပါ'
              ),
              'warning'
            );
            return;
          }
          if (canUsePromotions) {
            void refreshActivePromotions();
          }
          setShowMobileCart(false);
          setShowPayment(true);
        }}
        onOpenHeldBills={() => {
          setShowMobileCart(false);
          setShowHeldBillsModal(true);
        }}
        taxRate={taxRate}
        activePromotions={canUsePromotions ? activePromotions : []}
        canSell={canSell}
        canOverridePrice={canOverridePrice}
        canUsePromotions={canUsePromotions}
        canUseQuotations={canUseQuotations}
        isMobileOpen={showMobileCart}
        onClose={() => setShowMobileCart(false)}
      />

      <button
        className="pos-mobile-cart-toggle"
        type="button"
        onClick={() => setShowMobileCart(true)}
        aria-label={`${t('openCart')}${cartItemCount > 0 ? `, ${cartItemCount} ${t('items')}` : ''}`}
      >
        <span aria-hidden="true">{t('cart')}</span>
        {cartItemCount > 0 && <span className="pos-cart-count">{formatQuantity(cartItemCount)}</span>}
        <strong>{t('viewOrder')}</strong>
      </button>

      <POSQueueModals
        showHeldBillsModal={showHeldBillsModal}
        onCloseHeldBills={() => setShowHeldBillsModal(false)}
        heldBills={heldBills}
        onResumeHeldBill={resumeHeldBill}
        onRemoveHeldBill={removeHeldBill}
        showQueuedModal={showQueuedModal}
        onCloseQueued={() => setShowQueuedModal(false)}
        queuedSales={queuedSales}
        isOnline={isOnline}
        isSyncing={isSyncing}
        onSyncAll={() => void handleRunQueueSync()}
        onRemoveQueuedSale={removeQueuedSale}
        showFailedQueueModal={showFailedQueueModal}
        onCloseFailed={() => setShowFailedQueueModal(false)}
        failedSales={failedSales}
        onRetryFailedSale={(clientSaleId) => {
          retryFailedSale(clientSaleId);
          void handleRunQueueSync();
        }}
        onDiscardFailedSale={discardFailedSale}
      />

      {/* Payment Modal */}
      {showPayment && (
        <PaymentModal
          storeId={storeId}
          onClose={() => {
            if (paymentProcessingRef.current) return;
            setShowPayment(false);
            setFocusPaymentCustomer(false);
          }}
          onProcessingChange={(processing) => {
            paymentProcessingRef.current = processing;
          }}
          onSuccess={handlePaymentSuccess}
          taxRate={taxRate}
          activePromotions={canUsePromotions ? activePromotions : []}
          hasOpenShift={hasOpenShift}
          autoFocusCustomer={focusPaymentCustomer}
          canUseOfflineQueue={canUseOfflineQueue}
          canUseCreditLedger={canUseCreditLedger}
          canUseLoyaltyPoints={canUseLoyaltyPoints}
          canUsePromotions={canUsePromotions}
          canUseQuotations={canUseQuotations}
          canUseCustomerDisplay={canUseCustomerDisplay}
          canOverridePrice={canOverridePrice}
        />
      )}

      {/* Camera Barcode Scanner (strictly mounted when opened so @zxing/browser stays lazy) */}
      {showCameraScanner && (
        <CameraBarcodeModal
          isOpen={showCameraScanner}
          continuous
          onDetected={(code) => {
            const scanResult = addByScannedCode(code);
            if (scanResult === 'added') {
              addToast(`${t('Added', 'ထည့်ပြီး')}: ${code}`, 'success');
            } else if (scanResult === 'out_of_stock') {
              addToast(
                `${t('Out of stock / max reached', 'လက်ကျန်မလုံလောက်ပါ')}: ${code}`,
                'warning'
              );
            } else {
              addToast(t(`Product not found: ${code}`, `ပစ္စည်းမတွေ့ပါ: ${code}`), 'error');
            }
          }}
          onClose={() => setShowCameraScanner(false)}
        />
      )}

      {/* Keyboard Shortcuts Cheat Sheet */}
      {showShortcutsModal && (
        <KeyboardShortcutsModal
          isOpen={showShortcutsModal}
          onClose={() => setShowShortcutsModal(false)}
        />
      )}

      {/* Receipt */}
      {receiptData && <Receipt data={receiptData} onNewSale={handleNewSale} />}
    </div>
  );
}
