'use client';

import { useState, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { useAppStore } from '@/lib/store';
import { formatQuantity, isFractionalUnit, roundQuantity } from '@/lib/utils';
import type { StocktakeItemDTO, StocktakeSessionDTO } from '@/types';
import {
  parseDraftCount,
  type StocktakeLiveMetrics,
} from '@/components/stocktake/StocktakeItemsTable';

export type StocktakeFilterMode = 'ALL' | 'UNCOUNTED' | 'VARIANCE';

function buildDraftMaps(session: StocktakeSessionDTO) {
  const counts: Record<string, string> = {};
  const notes: Record<string, string> = {};
  (session.items ?? []).forEach((item) => {
    counts[item.id] = item.countedQty === null ? '' : String(item.countedQty);
    notes[item.id] = item.notes || '';
  });
  return { counts, notes };
}

interface UseStocktakeWorkspaceOptions {
  session: StocktakeSessionDTO;
  onSessionUpdated: (updated: StocktakeSessionDTO) => void;
}

export function useStocktakeWorkspace({
  session,
  onSessionUpdated,
}: UseStocktakeWorkspaceOptions) {
  const router = useRouter();
  const { language, t } = useI18n();
  const { addToast } = useToast();

  const initialDrafts = useMemo(() => buildDraftMaps(session), [session]);
  const [draftCounts, setDraftCounts] = useState<Record<string, string>>(initialDrafts.counts);
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>(initialDrafts.notes);
  const [scanInput, setScanInput] = useState('');
  const [filterMode, setFilterMode] = useState<StocktakeFilterMode>('ALL');
  const [saving, setSaving] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [showCameraScanner, setShowCameraScanner] = useState(false);
  const [showCompleteConfirm, setShowCompleteConfirm] = useState(false);
  const scanInputRef = useRef<HTMLInputElement>(null);

  function hydrateDrafts(nextSession: StocktakeSessionDTO) {
    const maps = buildDraftMaps(nextSession);
    setDraftCounts(maps.counts);
    setDraftNotes(maps.notes);
  }

  function setItemCount(itemId: string, value: string) {
    setDraftCounts((prev) => ({ ...prev, [itemId]: value }));
  }

  function setItemNote(itemId: string, value: string) {
    setDraftNotes((prev) => ({ ...prev, [itemId]: value }));
  }

  function handleBarcodeScan(code: string) {
    if (session.status !== 'IN_PROGRESS') return;
    const cleaned = code.trim().toLowerCase();
    if (!cleaned) return;

    let match: StocktakeItemDTO | undefined;
    let incrementQty = 1;
    let matchedUnitLabel: string | null = null;

    for (const item of session.items ?? []) {
      if (
        item.product?.barcode?.toLowerCase() === cleaned ||
        item.product?.sku.toLowerCase() === cleaned
      ) {
        match = item;
        incrementQty = 1;
        break;
      }
      const matchedUnit = item.product?.productUnits?.find(
        (u) => u.barcode && u.barcode.toLowerCase() === cleaned
      );
      if (matchedUnit) {
        match = item;
        incrementQty = roundQuantity(matchedUnit.conversionFactor);
        matchedUnitLabel = `${matchedUnit.unitName} (+${formatQuantity(incrementQty, item.product?.unit)})`;
        break;
      }
    }

    if (!match) {
      addToast(
        t(`No product found for "${code}"`, `"${code}" နှင့်ကိုက်ညီသော ပစ္စည်းမတွေ့ပါ`),
        'error'
      );
      return;
    }

    const parsedCurrent = parseDraftCount(draftCounts[match.id]);
    const currentNum =
      parsedCurrent.valid && parsedCurrent.value !== null ? parsedCurrent.value : 0;
    const nextNum = roundQuantity(currentNum + incrementQty);
    setDraftCounts((prev) => ({ ...prev, [match.id]: String(nextNum) }));
    addToast(
      matchedUnitLabel
        ? `${match.product?.name} [${matchedUnitLabel}]: ${formatQuantity(nextNum, match.product?.unit)} ${match.product?.unit || ''}`
        : `${match.product?.name}: ${formatQuantity(nextNum, match.product?.unit)} ${match.product?.unit || ''}`,
      'info'
    );
    setScanInput('');
    scanInputRef.current?.focus();
  }

  async function saveCounts(): Promise<StocktakeSessionDTO | null> {
    setSaving(true);
    try {
      const changedPayload: Array<{ itemId: string; countedQty: number | null; notes: string | null }> = [];
      for (const item of session.items ?? []) {
        const parsed = parseDraftCount(draftCounts[item.id]);
        const displayName =
          language === 'mm' && item.product?.nameMm
            ? item.product.nameMm
            : item.product?.name || 'Item';
        if (!parsed.valid) {
          addToast(
            language === 'mm'
              ? `${displayName} အတွက် မှန်ကန်သော အရေအတွက် ထည့်သွင်းပါ`
              : `Invalid counted quantity for ${displayName}`,
            'error'
          );
          return null;
        }
        const unit = item.product?.unit;
        if (parsed.value !== null && !isFractionalUnit(unit) && !Number.isInteger(parsed.value)) {
          addToast(
            language === 'mm'
              ? `${displayName} (${unit || 'pcs'}) အတွက် ကိန်းပြည့်အရေအတွက်သာ ထည့်သွင်းနိုင်ပါသည်`
              : `${displayName} (${unit || 'pcs'}) requires a whole number quantity`,
            'error'
          );
          return null;
        }
        const nextNote = draftNotes[item.id]?.trim() || null;
        const origCounted =
          item.countedQty !== null && item.countedQty !== undefined
            ? roundQuantity(item.countedQty)
            : null;
        const origNote = item.notes?.trim() || null;

        if (parsed.value !== origCounted || nextNote !== origNote) {
          changedPayload.push({ itemId: item.id, countedQty: parsed.value, notes: nextNote });
        }
      }

      if (changedPayload.length === 0) return session;

      const CHUNK_SIZE = 250;
      let latestSession: StocktakeSessionDTO = session;
      for (let i = 0; i < changedPayload.length; i += CHUNK_SIZE) {
        const chunk = changedPayload.slice(i, i + CHUNK_SIZE);
        const res = await fetch(`/api/stocktake/${session.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: chunk }),
        });
        const data = await res.json();
        if (!res.ok) {
          addToast(data.error || t('Failed to save counts', 'သိမ်းဆည်းမရပါ'), 'error');
          return null;
        }
        latestSession = data;
      }

      onSessionUpdated(latestSession);
      hydrateDrafts(latestSession);
      addToast(t('Counts saved', 'ရေတွက်မှုများ သိမ်းဆည်းပြီးပါပြီ'), 'success');
      return latestSession;
    } catch {
      addToast(t('Network error', 'ကွန်ရက်ချို့ယွင်းချက်'), 'error');
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function handleCompleteSession() {
    setCompleting(true);
    try {
      const saved = await saveCounts();
      if (!saved) return;

      const res = await fetch(`/api/stocktake/${session.id}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ applyUncountedAsZero: false }),
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t('Failed to complete stocktake', 'အတည်ပြုမရပါ'), 'error');
        return;
      }
      onSessionUpdated(data);
      hydrateDrafts(data);
      setShowCompleteConfirm(false);
      useAppStore.getState().triggerLowStockRefresh();
      router.refresh();
      addToast(
        t(
          'Stocktake completed & inventory adjusted',
          'ကုန်လက်ကျန်စစ်ဆေးမှု အတည်ပြုပြီး Stock ချိန်ညှိပြီးပါပြီ'
        ),
        'success'
      );
    } catch {
      addToast(t('Network error', 'ကွန်ရက်ချို့ယွင်းချက်'), 'error');
    } finally {
      setCompleting(false);
    }
  }

  const liveMetrics: StocktakeLiveMetrics = useMemo(() => {
    const items = session.items ?? [];
    if (session.status === 'COMPLETED') {
      const counted = items.filter(
        (item) => item.countedQty !== null && item.countedQty !== undefined
      ).length;
      return {
        total: items.length,
        counted,
        varianceItems: session.varianceItems,
        netVarianceVal: Math.round(session.totalVarianceValue),
      };
    }

    let counted = 0;
    let varianceItems = 0;
    let netVarianceVal = 0;
    for (const item of items) {
      const parsed = parseDraftCount(draftCounts[item.id]);
      if (parsed.valid && parsed.value !== null) {
        counted += 1;
        const diff = roundQuantity(parsed.value - item.systemQty);
        if (Math.abs(diff) > 0.0001) {
          varianceItems += 1;
          netVarianceVal += diff * item.unitCost;
        }
      }
    }
    return { total: items.length, counted, varianceItems, netVarianceVal: Math.round(netVarianceVal) };
  }, [session, draftCounts]);

  const filteredItems = useMemo(() => {
    const items = session.items ?? [];
    const isCompleted = session.status === 'COMPLETED';
    return items.filter((item) => {
      if (isCompleted) {
        const hasCount = item.countedQty !== null && item.countedQty !== undefined;
        if (filterMode === 'UNCOUNTED') return !hasCount;
        if (filterMode === 'VARIANCE') return hasCount && Math.abs(item.varianceQty) > 0.0001;
        return true;
      }
      const parsed = parseDraftCount(draftCounts[item.id]);
      if (filterMode === 'UNCOUNTED') return parsed.value === null;
      if (filterMode === 'VARIANCE') {
        if (!parsed.valid || parsed.value === null) return false;
        const diff = roundQuantity(parsed.value - item.systemQty);
        return Math.abs(diff) > 0.0001;
      }
      return true;
    });
  }, [session, draftCounts, filterMode]);

  return {
    draftCounts,
    draftNotes,
    scanInput,
    setScanInput,
    filterMode,
    setFilterMode,
    saving,
    completing,
    showCameraScanner,
    setShowCameraScanner,
    showCompleteConfirm,
    setShowCompleteConfirm,
    scanInputRef,
    setItemCount,
    setItemNote,
    handleBarcodeScan,
    saveCounts,
    handleCompleteSession,
    liveMetrics,
    filteredItems,
  };
}
