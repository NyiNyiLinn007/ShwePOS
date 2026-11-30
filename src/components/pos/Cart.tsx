'use client';

import { getCartLineKey, useCartStore } from '@/store/cartStore';
import { useI18n } from '@/lib/i18n';
import { formatCurrency, formatQuantity, isFractionalUnit } from '@/lib/utils';
import {
  ShoppingCart,
  PauseCircle,
  X,
  Pencil,
  Banknote,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Tag,
} from '@/components/ui/Icons';
import { evaluateBestPromotion, type EvaluablePromotion } from '@/lib/promotionEngine';
import { useState, useMemo } from 'react';

interface CartProps {
  onOpenPayment: () => void;
  onOpenHeldBills?: () => void;
  taxRate: number;
  activePromotions?: EvaluablePromotion[];
  canSell?: boolean;
  canOverridePrice?: boolean;
  canUsePromotions?: boolean;
  canUseQuotations?: boolean;
  isMobileOpen?: boolean;
  onClose?: () => void;
}

export default function Cart({
  onOpenPayment,
  onOpenHeldBills,
  taxRate,
  activePromotions = [],
  canSell = true,
  canOverridePrice = true,
  canUsePromotions = true,
  canUseQuotations = true,
  isMobileOpen = false,
  onClose,
}: CartProps) {
  const { language, t } = useI18n();
  const items = useCartStore((s) => s.items);
  const discount = useCartStore((s) => s.discount);
  const discountType = useCartStore((s) => s.discountType);
  const promoCode = useCartStore((s) => s.promoCode);
  const activeQuotationId = useCartStore((s) => s.activeQuotationId);
  const clearActiveQuotation = useCartStore((s) => s.clearActiveQuotation);
  const setPromoCode = useCartStore((s) => s.setPromoCode);
  const heldBills = useCartStore((s) => s.heldBills);
  const removeItem = useCartStore((s) => s.removeItem);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const updateUnitPrice = useCartStore((s) => s.updateUnitPrice);
  const setItemUnit = useCartStore((s) => s.setItemUnit);
  const updateItemDiscount = useCartStore((s) => s.updateItemDiscount);
  const setDiscount = useCartStore((s) => s.setDiscount);
  const setDiscountType = useCartStore((s) => s.setDiscountType);
  const holdCurrentBill = useCartStore((s) => s.holdCurrentBill);
  const clearCart = useCartStore((s) => s.clearCart);
  const getSubtotal = useCartStore((s) => s.getSubtotal);
  const getItemDiscountTotal = useCartStore((s) => s.getItemDiscountTotal);
  const getCartDiscountAmount = useCartStore((s) => s.getCartDiscountAmount);
  const getTotal = useCartStore((s) => s.getTotal);
  const getItemCount = useCartStore((s) => s.getItemCount);

  const [isEditingDiscount, setIsEditingDiscount] = useState(false);
  const [discountInput, setDiscountInput] = useState('');
  const [editingQtyProductId, setEditingQtyProductId] = useState<string | null>(null);
  const [qtyInput, setQtyInput] = useState('');
  const [editingPriceProductId, setEditingPriceProductId] = useState<string | null>(null);
  const [priceInput, setPriceInput] = useState('');
  const [editingItemDiscountId, setEditingItemDiscountId] = useState<string | null>(null);
  const [itemDiscountInput, setItemDiscountInput] = useState('');

  const totalItems = getItemCount();
  const subtotal = getSubtotal();
  const itemDiscountTotal = getItemDiscountTotal();
  const cartDiscountAmount = getCartDiscountAmount();

  const promoEval = useMemo(() => {
    const skipAutoForQuote = Boolean(activeQuotationId && canUseQuotations) && !promoCode.trim();
    if (skipAutoForQuote || !canUsePromotions) {
      return {
        best: null,
        codeMatched: false,
        matchedPromo: null,
        matchedPromoDiscount: 0,
        codeFailureReason: null,
      };
    }
    const promoLines = items.map((item) => {
      const lineGross = Math.round(item.unitPrice * item.quantity);
      const lineDisc = Math.min(item.discount || 0, lineGross);
      return {
        productId: item.productId,
        categoryId: item.categoryId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        lineTotal: Math.max(0, lineGross - lineDisc),
      };
    });
    return evaluateBestPromotion(promoLines, activePromotions, promoCode, new Date(), cartDiscountAmount);
  }, [items, activePromotions, promoCode, cartDiscountAmount, activeQuotationId, canUseQuotations, canUsePromotions]);

  const afterCartDiscount = getTotal();
  const promoDiscountAmount = Math.min(
    afterCartDiscount,
    Math.round(promoEval.best?.discountAmount ?? 0)
  );
  const totalDiscountAmount = itemDiscountTotal + cartDiscountAmount + promoDiscountAmount;
  const total = Math.max(0, afterCartDiscount - promoDiscountAmount);
  const taxAmount = Math.round(total * (taxRate / 100));
  const grandTotal = total + taxAmount;

  const handleDiscountSubmit = () => {
    const val = parseFloat(discountInput);
    if (!Number.isNaN(val)) {
      setDiscount(val);
    }
    setIsEditingDiscount(false);
  };

  const handleQtySubmit = (productId: string) => {
    const val = parseFloat(qtyInput);
    if (!Number.isNaN(val) && val > 0) {
      updateQuantity(productId, val);
    }
    setEditingQtyProductId(null);
  };

  const handlePriceSubmit = (productId: string) => {
    const val = parseFloat(priceInput);
    if (!Number.isNaN(val) && val >= 0) {
      updateUnitPrice(productId, val);
    }
    setEditingPriceProductId(null);
  };

  const handleItemDiscountSubmit = (productId: string) => {
    const val = parseFloat(itemDiscountInput);
    if (!Number.isNaN(val) && val >= 0) {
      updateItemDiscount(productId, val);
    }
    setEditingItemDiscountId(null);
  };

  return (
    <div className={`pos-cart${isMobileOpen ? ' is-open' : ''}`}>
      {/* Header */}
      <div className="pos-cart-header">
        <div className="flex items-center gap-sm">
          <span className="pos-cart-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <ShoppingCart size={17} strokeWidth={1.75} />
            {t('cart')}
          </span>
          {totalItems > 0 && (
            <span className="pos-cart-count">{formatQuantity(totalItems)}</span>
          )}
        </div>
        <div className="flex items-center gap-xs">
          {heldBills.length > 0 && onOpenHeldBills && (
            <button
              className="btn btn-secondary btn-sm"
              onClick={onOpenHeldBills}
              type="button"
              title={t('View held bills', 'ဆိုင်းငံ့ဘောင်ချာများ ကြည့်ရန်')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <PauseCircle size={13} strokeWidth={1.75} />
              {heldBills.length}
            </button>
          )}
          {items.length > 0 && (
            <button
              className="btn btn-ghost btn-sm pos-clear-cart"
              onClick={clearCart}
              type="button"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <X size={13} strokeWidth={1.75} />
              {t('clear')}
            </button>
          )}
          {onClose && (
            <button className="btn btn-ghost btn-icon pos-cart-close" onClick={onClose} type="button" aria-label={t('close')}>
              <X size={16} strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>

      {/* Cart Items */}
      <div className="pos-cart-items">
        {items.length === 0 ? (
          <div className="pos-cart-empty">
            <div className="pos-cart-empty-icon">
              <ShoppingCart size={28} strokeWidth={1.5} />
            </div>
            <span>{t('cartEmpty')}</span>
            <span className="mm-text" style={{ fontSize: 'var(--text-xs)' }}>
              {t('Add items to get started', 'ပစ္စည်းများထည့်ပါ')}
            </span>
          </div>
        ) : (
          items.map((item) => {
            const lineKey = getCartLineKey(item);
            const fractional = isFractionalUnit(item.unit);
            const step = fractional ? 0.5 : 1;
            const factor = item.unitFactor ?? 1;
            const otherLinesBase = items.reduce(
              (sum, other) =>
                other.productId === item.productId && getCartLineKey(other) !== lineKey
                  ? sum + other.quantity * (other.unitFactor ?? 1)
                  : sum,
              0
            );
            const availBase = Math.max(0, item.maxStock - otherLinesBase);
            const maxForUnit = fractional
              ? availBase / factor
              : Math.floor(availBase / factor + 1e-9);
            const lineGross = Math.round(item.unitPrice * item.quantity);
            const lineDiscount = item.discount || 0;
            const lineNet = Math.max(0, lineGross - lineDiscount);
            const origPrice = item.originalUnitPrice ?? item.unitPrice;
            const isPriceOverridden = item.unitPrice !== origPrice;
            const effectiveUnitCost = (item.costPrice ?? 0) * factor;
            const isBelowCost = effectiveUnitCost > 0 && item.unitPrice < effectiveUnitCost;
            const hasAltUnits = (item.availableUnits?.length ?? 0) > 0;

            return (
              <div key={lineKey} className="pos-cart-item" style={{ flexWrap: 'wrap' }}>
                <div className="pos-cart-item-info" style={{ minWidth: '120px' }}>
                  <div className="pos-cart-item-name" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span>{language === 'mm' && item.nameMm ? item.nameMm : item.name}</span>
                    {hasAltUnits && (
                      <select
                        className="input"
                        value={item.productUnitId ?? ''}
                        onChange={(e) => setItemUnit(lineKey, e.target.value || null)}
                        title={t('Select packaging unit', 'ထုပ်ပိုးမှုယူနစ် ရွေးရန်')}
                        style={{
                          padding: '1px 6px',
                          fontSize: 11,
                          height: 22,
                          width: 'auto',
                          minWidth: 68,
                          fontWeight: 600,
                        }}
                      >
                        <option value="">{item.baseUnit ?? item.unit}</option>
                        {item.availableUnits!.map((u) => {
                          const canFit = availBase >= u.conversionFactor;
                          return (
                            <option key={u.id} value={u.id} disabled={!canFit}>
                              {u.unitName} (×{formatQuantity(u.conversionFactor)})
                            </option>
                          );
                        })}
                      </select>
                    )}
                  </div>
                  <div className="pos-cart-item-price" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    {canOverridePrice && editingPriceProductId === lineKey ? (
                      <input
                        type="number"
                        className="input"
                        value={priceInput}
                        onChange={(e) => setPriceInput(e.target.value)}
                        onBlur={() => handlePriceSubmit(lineKey)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handlePriceSubmit(lineKey);
                          if (e.key === 'Escape') setEditingPriceProductId(null);
                        }}
                        autoFocus
                        min={0}
                        placeholder="Price K"
                        style={{ width: 84, padding: '1px 4px', fontSize: 11, textAlign: 'right' }}
                      />
                    ) : canOverridePrice ? (
                      <button
                        type="button"
                        onClick={() => {
                          setPriceInput(String(item.unitPrice));
                          setEditingPriceProductId(lineKey);
                        }}
                        title={t('Click to override unit price', 'ဈေးနှုန်းပြင်ရောင်းရန် နှိပ်ပါ')}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          fontSize: 'inherit',
                          color: isBelowCost ? 'var(--danger)' : isPriceOverridden ? 'var(--warning)' : 'inherit',
                          fontWeight: isPriceOverridden ? 700 : undefined,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3,
                        }}
                      >
                        <span>{formatCurrency(item.unitPrice)}</span>
                        <Pencil size={10} strokeWidth={1.75} style={{ opacity: 0.7 }} />
                      </button>
                    ) : (
                      <span
                        style={{
                          color: isPriceOverridden ? 'var(--warning)' : 'inherit',
                          fontWeight: isPriceOverridden ? 700 : undefined,
                        }}
                      >
                        {formatCurrency(item.unitPrice)}
                      </span>
                    )}
                    {isPriceOverridden && canOverridePrice && (
                      <>
                        <span style={{ textDecoration: 'line-through', opacity: 0.55, fontSize: 10 }}>
                          {formatCurrency(origPrice)}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateUnitPrice(lineKey, origPrice)}
                          title={t('Reset to catalog price', 'မူလဈေးသို့ ပြန်ထားရန်')}
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            color: 'var(--text-muted)',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                          }}
                        >
                          <RotateCcw size={10} strokeWidth={2} />
                        </button>
                      </>
                    )}
                    <span>
                      × {formatQuantity(item.quantity)} {item.unit}
                    </span>
                    {canOverridePrice && editingItemDiscountId === lineKey ? (
                      <input
                        type="number"
                        className="input"
                        value={itemDiscountInput}
                        onChange={(e) => setItemDiscountInput(e.target.value)}
                        onBlur={() => handleItemDiscountSubmit(lineKey)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleItemDiscountSubmit(lineKey);
                          if (e.key === 'Escape') setEditingItemDiscountId(null);
                        }}
                        autoFocus
                        min={0}
                        max={lineGross}
                        placeholder="Disc K"
                        style={{ width: 72, padding: '1px 4px', fontSize: 11 }}
                      />
                    ) : canOverridePrice ? (
                      <button
                        type="button"
                        onClick={() => {
                          setItemDiscountInput(String(lineDiscount || ''));
                          setEditingItemDiscountId(lineKey);
                        }}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          fontSize: 11,
                          color: lineDiscount > 0 ? 'var(--danger)' : 'var(--text-muted)',
                          cursor: 'pointer',
                          textDecoration: 'underline',
                        }}
                      >
                        {lineDiscount > 0 ? `−${formatCurrency(lineDiscount)}` : `+${t('discount')}`}
                      </button>
                    ) : lineDiscount > 0 ? (
                      <span style={{ fontSize: 11, color: 'var(--danger)' }}>
                        −{formatCurrency(lineDiscount)}
                      </span>
                    ) : null}
                  </div>
                  {isBelowCost && (
                    <div
                      style={{
                        marginTop: 2,
                        fontSize: 10,
                        fontWeight: 700,
                        color: 'var(--danger)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 3,
                      }}
                    >
                      <AlertTriangle size={10} strokeWidth={2} />
                      {t('Below cost price', 'အရင်းဈေးအောက် ရောက်နေသည်')} ({formatCurrency(effectiveUnitCost)})
                    </div>
                  )}
                </div>
                <div className="pos-cart-item-qty">
                  <button
                    onClick={() => updateQuantity(lineKey, item.quantity - step)}
                    type="button"
                    aria-label={t('decreaseQuantity')}
                  >
                    −
                  </button>
                  {editingQtyProductId === lineKey ? (
                    <input
                      type="number"
                      className="input"
                      value={qtyInput}
                      onChange={(e) => setQtyInput(e.target.value)}
                      onBlur={() => handleQtySubmit(lineKey)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleQtySubmit(lineKey);
                        if (e.key === 'Escape') setEditingQtyProductId(null);
                      }}
                      autoFocus
                      min={fractional ? 0.01 : 1}
                      max={maxForUnit}
                      step={fractional ? 'any' : 1}
                      style={{ width: 54, padding: '2px 4px', fontSize: 12, textAlign: 'center' }}
                    />
                  ) : (
                    <span
                      onClick={() => {
                        setQtyInput(String(item.quantity));
                        setEditingQtyProductId(lineKey);
                      }}
                      title={t('Click to enter quantity', 'အရေအတွက် ရိုက်ထည့်ရန် နှိပ်ပါ')}
                      style={{ cursor: 'pointer', minWidth: 28, textAlign: 'center' }}
                    >
                      {formatQuantity(item.quantity)}
                    </span>
                  )}
                  <button
                    onClick={() => updateQuantity(lineKey, item.quantity + step)}
                    type="button"
                    aria-label={t('increaseQuantity')}
                    disabled={item.quantity >= maxForUnit}
                    style={
                      item.quantity >= maxForUnit
                        ? { opacity: 0.4, cursor: 'not-allowed' }
                        : undefined
                    }
                  >
                    +
                  </button>
                </div>
                <div className="pos-cart-item-total">
                  {formatCurrency(lineNet)}
                </div>
                <button
                  className="pos-cart-item-remove"
                  onClick={() => removeItem(lineKey)}
                  type="button"
                  aria-label={`${t('removeItem')}: ${item.name}`}
                >
                  <X size={13} strokeWidth={2} />
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Summary */}
      {items.length > 0 && (
        <>
          <div className="pos-cart-summary">
            <div className="pos-cart-summary-row">
              <span style={{ color: 'var(--text-secondary)' }}>{t('subtotal')}</span>
              <span>{formatCurrency(subtotal)}</span>
            </div>
            {itemDiscountTotal > 0 && (
              <div className="pos-cart-summary-row">
                <span style={{ color: 'var(--text-secondary)' }}>{t('Item Discounts', 'ပစ္စည်းလျှော့ဈေး')}</span>
                <span style={{ color: 'var(--danger)' }}>−{formatCurrency(itemDiscountTotal)}</span>
              </div>
            )}
            <div className="pos-cart-summary-row">
              <span
                style={{
                  color: 'var(--text-secondary)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  flexWrap: 'wrap',
                }}
              >
                <span
                  style={{ cursor: canOverridePrice ? 'pointer' : 'default' }}
                  onClick={() => {
                    if (!canOverridePrice) return;
                    setDiscountInput(discount.toString());
                    setIsEditingDiscount(true);
                  }}
                >
                  {t('discount')}
                </span>
                {canOverridePrice && (
                  <>
                    <button
                      type="button"
                      className="badge badge-neutral"
                      style={{ cursor: 'pointer', border: 'none', padding: '1px 6px', fontSize: 10 }}
                      onClick={() => setDiscountType(discountType === 'PERCENT' ? 'FIXED' : 'PERCENT')}
                      title={t('Toggle % or Kyat discount', '% သို့မဟုတ် ကျပ်ဂဏန်း လျှော့ဈေးပြောင်းရန်')}
                    >
                      {discountType === 'PERCENT' ? '%' : 'K'}
                    </button>
                    {isEditingDiscount ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <input
                          type="number"
                          className="input"
                          value={discountInput}
                          onChange={(e) => setDiscountInput(e.target.value)}
                          onBlur={handleDiscountSubmit}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleDiscountSubmit();
                            if (e.key === 'Escape') setIsEditingDiscount(false);
                          }}
                          autoFocus
                          min={0}
                          max={discountType === 'PERCENT' ? 100 : subtotal}
                          step={1}
                          style={{
                            width: '72px',
                            padding: '2px 6px',
                            fontSize: 'var(--text-xs)',
                            textAlign: 'right',
                          }}
                        />
                      </span>
                    ) : (
                      <span
                        style={{
                          fontSize: 'var(--text-xs)',
                          color: 'var(--text-muted)',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3,
                        }}
                        onClick={() => {
                          setDiscountInput(discount.toString());
                          setIsEditingDiscount(true);
                        }}
                      >
                        ({discountType === 'PERCENT' ? `${discount}%` : formatCurrency(discount)}) <Pencil size={11} strokeWidth={1.75} />
                      </span>
                    )}
                  </>
                )}
              </span>
              <span style={{ color: cartDiscountAmount > 0 ? 'var(--danger)' : undefined }}>
                {cartDiscountAmount > 0 ? '−' : ''}{formatCurrency(cartDiscountAmount)}
              </span>
            </div>

            {/* Active Quotation Badge (Clearable) */}
            {activeQuotationId && (
              <div
                className="pos-cart-summary-row"
                style={{
                  margin: '4px 0',
                  padding: '4px 8px',
                  borderRadius: 'var(--radius-sm)',
                  background: canUseQuotations ? 'var(--info-light)' : 'var(--warning-light)',
                  color: canUseQuotations ? 'var(--info)' : 'var(--warning)',
                  fontSize: 11,
                  fontWeight: 600,
                }}
              >
                <span>
                  {canUseQuotations
                    ? t('Linked Wholesale Quotation', 'ချိတ်ဆက်ထားသော Quotation')
                    : t('Quotation locked on Free plan (ignored at checkout)', 'Free Plan တွင် Quotation မသုံးနိုင်ပါ')}
                </span>
                <button
                  type="button"
                  onClick={clearActiveQuotation}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: 'inherit',
                    padding: 0,
                    display: 'inline-flex',
                  }}
                  title={t('Detach quotation', 'Quotation ဖြုတ်ရန်')}
                >
                  <X size={12} />
                </button>
              </div>
            )}

            {/* Promo Code & Auto-Promotion Row */}
            {canUsePromotions && activePromotions.length > 0 && (
              <div style={{ margin: '6px 0' }}>
                <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                  <div style={{ position: 'relative', flex: 1 }}>
                    <input
                      type="text"
                      className="input"
                      style={{ height: 28, fontSize: 11, paddingLeft: 24, paddingRight: 22 }}
                      placeholder={t('Promo code (optional)...', 'Promo Code ရှိလျှင်ထည့်ပါ...')}
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value)}
                    />
                    <Tag
                      size={11}
                      strokeWidth={1.75}
                      style={{
                        position: 'absolute',
                        left: 8,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: 'var(--text-muted)',
                      }}
                    />
                    {promoCode && (
                      <button
                        type="button"
                        onClick={() => setPromoCode('')}
                        style={{
                          position: 'absolute',
                          right: 6,
                          top: '50%',
                          transform: 'translateY(-50%)',
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          color: 'var(--text-muted)',
                          padding: 0,
                          display: 'inline-flex',
                        }}
                      >
                        <X size={11} />
                      </button>
                    )}
                  </div>
                </div>
                {promoEval.best && promoDiscountAmount > 0 && (
                  <div
                    className="pos-cart-summary-row"
                    style={{
                      marginTop: 4,
                      padding: '4px 8px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--success-light)',
                      color: 'var(--success)',
                      fontSize: 11,
                      fontWeight: 600,
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Sparkles size={11} strokeWidth={2} />
                      {language === 'mm' && promoEval.best.promotion.nameMm
                        ? promoEval.best.promotion.nameMm
                        : promoEval.best.promotion.name}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)' }}>
                      −{formatCurrency(promoDiscountAmount)}
                    </span>
                  </div>
                )}
                {promoCode.trim() && promoEval.codeFailureReason && (
                  <div style={{ fontSize: 10, color: 'var(--warning)', marginTop: 2 }}>
                    {promoEval.codeFailureReason === 'MIN_SPEND_NOT_MET' && promoEval.matchedPromo?.minSpend ? (
                      <>
                        {t('Minimum spend required:', 'အနည်းဆုံး ဝယ်ယူရမည့်ပမာဏ -')}{' '}
                        {formatCurrency(promoEval.matchedPromo.minSpend)}
                      </>
                    ) : promoEval.codeFailureReason === 'NO_ELIGIBLE_ITEMS' ? (
                      t(
                        'Cart does not meet eligible items or quantity for this code',
                        'ဤ Promo Code နှင့် ကိုက်ညီသော ပစ္စည်း သို့မဟုတ် အရေအတွက် မပြည့်သေးပါ'
                      )
                    ) : promoEval.codeFailureReason === 'OUTPERFORMED' ? (
                      t(
                        'Another active promotion gives a larger discount and was applied instead',
                        'အခြား ပရိုမိုးရှင်းက ပိုမိုသက်သာသဖြင့် ၎င်းကို အလိုအလျောက် သုံးထားပါသည်'
                      )
                    ) : (
                      t('Promo code not valid or expired', 'Promo Code မမှန်ကန် သို့မဟုတ် သက်တမ်းကုန်ပါပြီ')
                    )}
                  </div>
                )}
              </div>
            )}
            {taxRate > 0 && (
              <div className="pos-cart-summary-row">
                <span style={{ color: 'var(--text-secondary)' }}>{t('Tax', 'အခွန်')} ({taxRate}%)</span>
                <span>{formatCurrency(taxAmount)}</span>
              </div>
            )}
            <div className="pos-cart-summary-row total">
              <span>{t('Total', 'စုစုပေါင်း')}</span>
              <span>{formatCurrency(grandTotal)}</span>
            </div>
            {totalDiscountAmount > 0 && (
              <div style={{ fontSize: 11, color: 'var(--success)', textAlign: 'right' }}>
                {t('Total Saved', 'စုစုပေါင်းသက်သာငွေ')}: {formatCurrency(totalDiscountAmount)}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="pos-cart-actions" style={{ display: 'flex', gap: 'var(--space-xs)' }}>
            <button
              className="btn btn-secondary btn-lg"
              onClick={() => holdCurrentBill()}
              type="button"
              style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
              title={t('Hold this bill for later', 'ဘောင်ချာ ခေတ္တဆိုင်းငံ့ထားရန်')}
            >
              <PauseCircle size={16} strokeWidth={1.75} />
              {t('Hold', 'ဆိုင်းငံ့')}
            </button>
            <button
              className="btn btn-primary btn-lg"
              onClick={onOpenPayment}
              disabled={!canSell}
              title={!canSell ? t('View-only POS access', 'POS ကြည့်ရှုခွင့်သာ ရှိသည်') : undefined}
              type="button"
              style={{ flex: 2, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            >
              <Banknote size={17} strokeWidth={1.75} />
              {t('Pay Now', 'ငွေပေးရန်')} ({formatCurrency(grandTotal)})
            </button>
          </div>
        </>
      )}
    </div>
  );
}
