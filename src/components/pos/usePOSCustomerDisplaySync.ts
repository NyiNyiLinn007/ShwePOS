'use client';

import { useEffect } from 'react';
import { useCartStore, type DiscountType } from '@/store/cartStore';
import { evaluateBestPromotion, type EvaluablePromotion } from '@/lib/promotionEngine';
import { broadcastCustomerDisplay } from '@/lib/customerDisplayChannel';
import type { Language } from '@/lib/i18n';
import type { CartItem } from '@/types';
import type { ReceiptData } from '@/components/pos/Receipt';

interface UsePOSCustomerDisplaySyncParams {
  storeId: string;
  cartItems: CartItem[];
  cartDiscount: number;
  cartDiscountType: DiscountType;
  cartPromoCode: string;
  activeQuotationId: string | null;
  activePromotions: EvaluablePromotion[];
  canUsePromotions: boolean;
  canUseQuotations: boolean;
  canUseCustomerDisplay: boolean;
  taxRate: number;
  receiptData: ReceiptData | null;
  showPayment: boolean;
  businessName: string;
  businessNameMm: string | null;
  businessLogo: string | null;
  language: Language;
}

export function usePOSCustomerDisplaySync({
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
}: UsePOSCustomerDisplaySyncParams) {
  // Broadcast cart / completed state to dual-screen Customer Display (/pos/display)
  useEffect(() => {
    if (!canUseCustomerDisplay) return;
    if (showPayment) return; // PaymentModal manages QR broadcast while open
    if (receiptData) {
      broadcastCustomerDisplay(
        {
          mode: 'COMPLETED',
          businessName,
          businessNameMm,
          logo: businessLogo,
          items: [],
          subtotal: receiptData.subtotal,
          discountAmount: receiptData.discountAmount,
          taxAmount: receiptData.taxAmount,
          grandTotal: receiptData.totalAmount,
          paidAmount: receiptData.paidAmount,
          dueAmount: receiptData.dueAmount,
          changeAmount: receiptData.changeAmount,
          invoiceNumber: receiptData.invoiceNumber,
          updatedAt: Date.now(),
        },
        storeId
      );
      return;
    }
    if (cartItems.length === 0) {
      broadcastCustomerDisplay(
        {
          mode: 'IDLE',
          businessName,
          businessNameMm,
          logo: businessLogo,
          items: [],
          subtotal: 0,
          discountAmount: 0,
          taxAmount: 0,
          grandTotal: 0,
          updatedAt: Date.now(),
        },
        storeId
      );
      return;
    }

    const store = useCartStore.getState();
    const subtotal = store.getSubtotal();
    const itemDisc = store.getItemDiscountTotal();
    const cartDisc = store.getCartDiscountAmount();
    const skipAutoForQuote =
      Boolean(activeQuotationId && canUseQuotations) && !cartPromoCode.trim();
    const promoLines = cartItems.map((item) => {
      const gross = Math.round(item.unitPrice * item.quantity);
      return {
        productId: item.productId,
        categoryId: item.categoryId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        lineTotal: Math.max(0, gross - (item.discount || 0)),
      };
    });
    const promoEval =
      skipAutoForQuote || !canUsePromotions
        ? { best: null, codeError: null }
        : evaluateBestPromotion(
            promoLines,
            activePromotions,
            cartPromoCode,
            new Date(),
            cartDisc
          );
    const afterCartDisc = store.getTotal();
    const promoDisc = Math.min(afterCartDisc, Math.round(promoEval.best?.discountAmount ?? 0));
    const netBeforeTax = Math.max(0, afterCartDisc - promoDisc);
    const taxAmt = Math.round(netBeforeTax * (taxRate / 100));

    broadcastCustomerDisplay(
      {
        mode: 'CART',
        businessName,
        businessNameMm,
        logo: businessLogo,
        items: cartItems.map((i) => ({
          name: i.name,
          nameMm: i.nameMm,
          quantity: i.quantity,
          unit: i.unit,
          unitPrice: i.unitPrice,
          lineTotal: Math.max(0, Math.round(i.unitPrice * i.quantity) - (i.discount || 0)),
        })),
        subtotal,
        discountAmount: itemDisc + cartDisc + promoDisc,
        promoLabel: promoEval.best
          ? language === 'mm' && promoEval.best.promotion.nameMm
            ? promoEval.best.promotion.nameMm
            : promoEval.best.promotion.name
          : null,
        taxAmount: taxAmt,
        grandTotal: netBeforeTax + taxAmt,
        updatedAt: Date.now(),
      },
      storeId
    );
  }, [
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
  ]);
}
