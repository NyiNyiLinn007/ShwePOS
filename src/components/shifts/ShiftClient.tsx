'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import {
  ShiftCurrentSection,
  type Shift,
} from '@/components/shifts/ShiftCurrentSection';
import { ShiftHistorySection } from '@/components/shifts/ShiftHistorySection';
import { ShiftReportModal } from '@/components/shifts/ShiftReportModal';

interface ShiftClientProps {
  userRole: string;
  userName: string;
  currentUserId?: string;
  canEditShifts?: boolean;
  canOverrideShifts?: boolean;
  canViewAllShifts?: boolean;
}

export default function ShiftClient({
  userRole,
  userName,
  currentUserId,
  canEditShifts = true,
  canOverrideShifts,
  canViewAllShifts,
}: ShiftClientProps) {
  const { language, t } = useI18n();
  const { addToast } = useToast();
  const [current, setCurrent] = useState<Shift | null>(null);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [openingCash, setOpeningCash] = useState('0');
  const [openingNotes, setOpeningNotes] = useState('');
  const [actualCash, setActualCash] = useState('');
  const [closingNotes, setClosingNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showCloseForm, setShowCloseForm] = useState(false);
  const [reportShift, setReportShift] = useState<Shift | null>(null);

  // Paid-In / Paid-Out state
  const [movementMode, setMovementMode] = useState<'PAID_IN' | 'PAID_OUT' | null>(null);
  const [movementAmount, setMovementAmount] = useState('');
  const [movementReason, setMovementReason] = useState('');

  // Manager override close modal state for any open shift in Shift History
  const [overrideShiftTarget, setOverrideShiftTarget] = useState<Shift | null>(null);
  const [overrideActualCash, setOverrideActualCash] = useState('');
  const [overrideNotes, setOverrideNotes] = useState('');

  const canOverride = canOverrideShifts ?? (userRole === 'ADMIN' || userRole === 'MANAGER');
  const showsAllShifts = canViewAllShifts ?? canOverride;

  async function loadShifts() {
    setLoading(true);
    try {
      const response = await fetch('/api/shifts', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t('loadingShift'));
      setCurrent(data.current ?? null);
      setShifts(data.shifts ?? []);
    } catch (error) {
      addToast(error instanceof Error ? error.message : t('loadingShift'), 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadShifts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (current) {
      setActualCash(String(current.expectedCash));
    }
  }, [current]);

  const canCloseCurrent = Boolean(
    current &&
      canEditShifts &&
      ((currentUserId ? current.userId === currentUserId : true) || canOverride)
  );

  const variancePreview = useMemo(() => {
    if (!current || actualCash.trim() === '') return null;
    const value = Number(actualCash);
    return Number.isFinite(value) ? Math.round((value - current.expectedCash) * 100) / 100 : null;
  }, [actualCash, current]);

  async function openShift() {
    const amount = openingCash.trim() === '' ? Number.NaN : Number(openingCash);
    if (!Number.isFinite(amount) || amount < 0) {
      addToast(
        t('Opening cash must be zero or more', 'အဖွင့်ငွေသည် သုည သို့မဟုတ် ထိုထက်ပိုရပါမည်'),
        'error'
      );
      return;
    }
    setSaving(true);
    try {
      const response = await fetch('/api/shifts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ openingCash: amount, notes: openingNotes || null }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t('openShift'));
      addToast(t('shiftOpened'), 'success');
      setOpeningNotes('');
      await loadShifts();
    } catch (error) {
      addToast(error instanceof Error ? error.message : t('openShift'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function submitCashMovement() {
    if (!current || !movementMode) return;
    const amount = Number(movementAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      addToast(t('Amount must be greater than zero', 'ပမာဏသည် သုညထက် ကြီးရပါမည်'), 'error');
      return;
    }
    if (!movementReason.trim()) {
      addToast(t('Reason is required', 'အကြောင်းပြချက် ထည့်သွင်းရန် လိုအပ်ပါသည်'), 'error');
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(`/api/shifts/${current.id}/movements`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: movementMode,
          amount,
          reason: movementReason.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(
          data.error || t('Failed to record movement', 'ငွေအဝင်အထွက် မှတ်တမ်းတင်မရပါ')
        );
      }
      addToast(
        movementMode === 'PAID_IN'
          ? t('Cash paid-in recorded', 'ငွေသေတ္တာအတွင်း ငွေသွင်းခြင်း မှတ်တမ်းတင်ပြီးပါပြီ')
          : t('Cash paid-out recorded', 'ငွေသေတ္တာမှ ငွေထုတ်ခြင်း မှတ်တမ်းတင်ပြီးပါပြီ'),
        'success'
      );
      setMovementMode(null);
      setMovementAmount('');
      setMovementReason('');
      await loadShifts();
    } catch (error) {
      addToast(
        error instanceof Error
          ? error.message
          : t('Failed to record movement', 'ငွေအဝင်အထွက် မှတ်တမ်းတင်မရပါ'),
        'error'
      );
    } finally {
      setSaving(false);
    }
  }

  async function closeShift() {
    if (!current) return;
    const amount = actualCash.trim() === '' ? Number.NaN : Number(actualCash);
    if (!Number.isFinite(amount) || amount < 0) {
      addToast(
        t('Actual cash must be zero or more', 'အမှန်တကယ်ငွေသည် သုည သို့မဟုတ် ထိုထက်ပိုရပါမည်'),
        'error'
      );
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(`/api/shifts/${current.id}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actualCash: amount, notes: closingNotes || null }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t('closeShift'));
      addToast(t('shiftClosed'), 'success');
      setShowCloseForm(false);
      setClosingNotes('');
      const closedShift = data?.shift ?? data;
      if (closedShift && closedShift.id) {
        setReportShift(closedShift);
      }
      await loadShifts();
    } catch (error) {
      addToast(error instanceof Error ? error.message : t('closeShift'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function submitOverrideClose() {
    if (!overrideShiftTarget) return;
    const amount = overrideActualCash.trim() === '' ? Number.NaN : Number(overrideActualCash);
    if (!Number.isFinite(amount) || amount < 0) {
      addToast(
        t(
          'Actual cash must be zero or more',
          'တကယ်ရေတွက်ရရှိငွေသည် သုည သို့မဟုတ် ထိုထက်ပိုရပါမည်'
        ),
        'error'
      );
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(`/api/shifts/${overrideShiftTarget.id}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actualCash: amount,
          notes: overrideNotes.trim() || `Manager override close by ${userName}`,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || t('Failed to close shift', 'အဆိုင်းပိတ်မရပါ'));
      }
      addToast(t('shiftClosed'), 'success');
      setOverrideShiftTarget(null);
      setOverrideActualCash('');
      setOverrideNotes('');
      const closedShift: Shift | null = data?.shift ?? (data?.id ? data : null);
      if (closedShift && closedShift.id) {
        setReportShift(closedShift);
      }
      await loadShifts();
    } catch (error) {
      addToast(
        error instanceof Error ? error.message : t('Failed to close shift', 'အဆိုင်းပိတ်မရပါ'),
        'error'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className={`page-title${language === 'mm' ? ' mm-text' : ''}`}>
            {t('cashierShift')}
          </h1>
          <p className={`page-subtitle${language === 'mm' ? ' mm-text' : ''}`}>
            {t('shiftSubtitle')}
          </p>
        </div>
        <div className="page-actions">
          <span className="badge badge-neutral">{userName}</span>
          <Link className="btn btn-secondary" href="/pos">
            {t('openPos')}
          </Link>
        </div>
      </div>

      <div className="page-body shift-page-body">
        {loading ? (
          <div className="loading-page">
            <div className="loading-spinner" />
            <span>{t('loadingShift')}</span>
          </div>
        ) : (
          <ShiftCurrentSection
            current={current}
            canEditShifts={canEditShifts}
            canCloseCurrent={canCloseCurrent}
            saving={saving}
            openingCash={openingCash}
            onOpeningCashChange={setOpeningCash}
            openingNotes={openingNotes}
            onOpeningNotesChange={setOpeningNotes}
            onOpenShift={openShift}
            actualCash={actualCash}
            onActualCashChange={setActualCash}
            closingNotes={closingNotes}
            onClosingNotesChange={setClosingNotes}
            variancePreview={variancePreview}
            showCloseForm={showCloseForm}
            onShowCloseFormChange={setShowCloseForm}
            onCloseShift={closeShift}
            movementMode={movementMode}
            onMovementModeChange={setMovementMode}
            movementAmount={movementAmount}
            onMovementAmountChange={setMovementAmount}
            movementReason={movementReason}
            onMovementReasonChange={setMovementReason}
            onSubmitCashMovement={submitCashMovement}
            onOpenReport={setReportShift}
          />
        )}

        <ShiftHistorySection
          shifts={shifts}
          showsAllShifts={showsAllShifts}
          canOverride={canOverride}
          saving={saving}
          overrideShiftTarget={overrideShiftTarget}
          overrideActualCash={overrideActualCash}
          overrideNotes={overrideNotes}
          onStartOverrideClose={(shift) => {
            setOverrideShiftTarget(shift);
            setOverrideActualCash(String(shift.expectedCash));
            setOverrideNotes('');
          }}
          onCancelOverrideClose={() => setOverrideShiftTarget(null)}
          onOverrideActualCashChange={setOverrideActualCash}
          onOverrideNotesChange={setOverrideNotes}
          onSubmitOverrideClose={submitOverrideClose}
          onOpenReport={setReportShift}
        />
      </div>

      <ShiftReportModal reportShift={reportShift} onClose={() => setReportShift(null)} />
    </div>
  );
}
