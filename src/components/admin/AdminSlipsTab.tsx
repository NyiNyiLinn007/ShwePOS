'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import {
  Ban,
  CheckCircle2,
  Loader2,
  X,
  ZoomIn,
} from '@/components/ui/Icons';
import { ImageLightboxModal } from '@/components/ui/ImageLightboxModal';

interface AdminSlipRow {
  id: string;
  storeId: string;
  storeName: string;
  storeSlug: string;
  currentPlanCode: string;
  storeSubscriptionStatus?: string;
  storeIsActive?: boolean;
  storeSuspendedReason?: string | null;
  requestType?: string;
  targetPlanCode: string;
  billingCycle: string;
  extraProductQty?: number;
  extraProductUnits?: number;
  extraUserQty?: number;
  extraBranchQty?: number;
  amountMmk: number;
  paymentProvider: string;
  transactionRef: string;
  payerPhone: string | null;
  slipImage: string | null;
  notes: string | null;
  status: string;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  submittedBy: { id: string; name: string; email: string };
  reviewedBy: { id: string; name: string; email: string } | null;
}

interface AdminSlipsTabProps {
  onSlipReviewed: () => void;
}

export function AdminSlipsTab({ onSlipReviewed }: AdminSlipsTabProps) {
  const { t } = useI18n();
  const { addToast } = useToast();

  const [statusFilter, setStatusFilter] = useState('PENDING');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [slips, setSlips] = useState<AdminSlipRow[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AdminSlipRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [previewImage, setPreviewImage] = useState<{ src: string; title: string } | null>(null);

  const fetchSlips = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        status: statusFilter,
        page: String(page),
        limit: '25',
      });
      const res = await fetch(`/api/admin/slips?${qs.toString()}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        addToast(json.error || t('Failed to load payment slips', 'ငွေလွှဲ Slip များ ဖတ်မရပါ'), 'error');
        return;
      }
      setSlips(json.requests ?? []);
      setPendingCount(json.pendingCount ?? 0);
      setTotalPages(json.pagination?.totalPages ?? 1);
      if (typeof json.pagination?.page === 'number' && json.pagination.page !== page) {
        setPage(json.pagination.page);
      }
    } catch {
      addToast(t('Network error loading payment slips', 'ကွန်ရက်ချို့ယွင်းမှု ဖြစ်ပွားပါသည်'), 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page, addToast, t]);

  useEffect(() => {
    void fetchSlips();
  }, [fetchSlips]);

  async function handleReview(slip: AdminSlipRow, action: 'APPROVE' | 'REJECT', note?: string) {
    setProcessingId(slip.id);
    try {
      const res = await fetch(`/api/admin/slips/${encodeURIComponent(slip.id)}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, reviewNote: note || null }),
      });
      const json = await res.json();
      if (!res.ok) {
        addToast(json.error || t('Review action failed', 'လုပ်ဆောင်မှု မအောင်မြင်ပါ'), 'error');
        return;
      }
      addToast(
        action === 'APPROVE'
          ? t(
              `Approved ${slip.storeName} (${slip.targetPlanCode}) — Invoice ${json.invoiceNumber}`,
              `${slip.storeName} (${slip.targetPlanCode}) ကို အတည်ပြုပြီးပါပြီ — ပြေစာ ${json.invoiceNumber}`
            )
          : t(`Rejected slip for ${slip.storeName}`, `${slip.storeName} ၏ Slip ကို ပယ်ချပြီးပါပြီ`),
        'success'
      );
      setRejectTarget(null);
      setRejectReason('');
      await fetchSlips();
      onSlipReviewed();
    } catch {
      addToast(t('Network error reviewing slip', 'ကွန်ရက်ချို့ယွင်းမှု ဖြစ်ပွားပါသည်'), 'error');
    } finally {
      setProcessingId(null);
    }
  }

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
        <div
          className="glass-card"
          style={{
            padding: 'var(--space-md)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as const).map((st) => (
              <button
                key={st}
                type="button"
                className={`btn btn-sm ${statusFilter === st ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => {
                  setPage(1);
                  setStatusFilter(st);
                }}
              >
                {st}
                {st === 'PENDING' && pendingCount > 0 ? ` (${pendingCount})` : ''}
              </button>
            ))}
          </div>
          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
            {t(
              'Approving atomically activates the plan & generates an official SubscriptionInvoice.',
              'အတည်ပြုလိုက်သည်နှင့် Plan ချက်ချင်းပွင့်ပြီး တရားဝင်ပြေစာ ထွက်ပါမည်။'
            )}
          </span>
        </div>

        <div className="glass-card" style={{ padding: 'var(--space-md)' }}>
          {loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 36 }}>
              <Loader2 size={22} className="spin" />
            </div>
          ) : slips.length === 0 ? (
            <div className="empty-state" style={{ padding: 36 }}>
              <div className="empty-state-title">
                {t('No payment slips in this queue', 'ဤစာရင်းတွင် ငွေလွှဲ Slip မရှိပါ')}
              </div>
            </div>
          ) : (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t('Submitted', 'တင်သွင်းချိန်')}</th>
                    <th>{t('Store & Owner', 'ဆိုင်နှင့် ပိုင်ရှင်')}</th>
                    <th>{t('Target Plan', 'တောင်းဆို Plan')}</th>
                    <th>{t('Payment Ref', 'ငွေလွှဲအချက်အလက်')}</th>
                    <th>{t('Slip', 'Slip ပုံ')}</th>
                    <th style={{ textAlign: 'right' }}>{t('Decision', 'ဆုံးဖြတ်ချက်')}</th>
                  </tr>
                </thead>
                <tbody>
                  {slips.map((s) => (
                    <tr key={s.id}>
                      <td style={{ fontSize: 'var(--text-xs)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                        {formatDateTime(s.createdAt)}
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 600 }}>{s.storeName}</span>
                          <span className="badge badge-neutral" style={{ fontSize: 10 }}>
                            {s.currentPlanCode}
                          </span>
                          {(s.storeIsActive === false || s.storeSubscriptionStatus === 'SUSPENDED') && (
                            <span className="badge badge-danger" style={{ fontSize: 10 }}>
                              SUSPENDED
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                          {s.submittedBy.name} ({s.submittedBy.email})
                        </div>
                      </td>
                      <td>
                        <div>
                          {s.requestType === 'ADDON' ? (
                            <span className="badge badge-primary">ADD-ON</span>
                          ) : (
                            <span className="badge badge-primary">{s.targetPlanCode}</span>
                          )}{' '}
                          <span style={{ fontSize: 'var(--text-xs)' }}>{s.billingCycle}</span>
                        </div>
                        {((s.extraProductUnits ?? 0) > 0 || (s.extraUserQty ?? 0) > 0 || (s.extraBranchQty ?? 0) > 0) && (
                          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--primary)', marginTop: 2 }}>
                            {[
                              (s.extraProductUnits ?? 0) > 0
                                ? `+${s.extraProductUnits!.toLocaleString()} ${t('Products', 'ကုန်ပစ္စည်း')}`
                                : null,
                              (s.extraUserQty ?? 0) > 0 ? `+${s.extraUserQty} ${t('Users', 'ဝန်ထမ်း')}` : null,
                              (s.extraBranchQty ?? 0) > 0 ? `+${s.extraBranchQty} ${t('Branches', 'ဆိုင်ခွဲ')}` : null,
                            ]
                              .filter(Boolean)
                              .join(' • ')}
                          </div>
                        )}
                        <div style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', marginTop: 2 }}>
                          {formatCurrency(s.amountMmk)}
                        </div>
                      </td>
                      <td style={{ fontSize: 'var(--text-xs)' }}>
                        <div><strong>{s.paymentProvider}</strong></div>
                        <div style={{ fontFamily: 'var(--font-mono)' }}>{s.transactionRef}</div>
                        {s.payerPhone && <div style={{ color: 'var(--text-muted)' }}>{s.payerPhone}</div>}
                        {s.notes && <div style={{ color: 'var(--text-muted)' }}>{s.notes}</div>}
                      </td>
                      <td>
                        {s.slipImage ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() =>
                              setPreviewImage({
                                src: s.slipImage!,
                                title: `${s.storeName} — ${s.paymentProvider} (${s.transactionRef}) • ${formatCurrency(s.amountMmk)}`,
                              })
                            }
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          >
                            <ZoomIn size={13} />
                            {t('View Slip', 'ကြည့်မည်')}
                          </button>
                        ) : (
                          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {s.status === 'PENDING' ? (
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={
                                processingId === s.id ||
                                s.storeIsActive === false ||
                                s.storeSubscriptionStatus === 'SUSPENDED'
                              }
                              title={
                                s.storeIsActive === false || s.storeSubscriptionStatus === 'SUSPENDED'
                                  ? t(
                                      'Unsuspend this store in Stores Directory before approving slips',
                                      'ဤဆိုင်ကို ရပ်ဆိုင်းထားသဖြင့် အရင်ပြန်ဖွင့်ပြီးမှ အတည်ပြုပါ'
                                    )
                                  : undefined
                              }
                              onClick={() => void handleReview(s, 'APPROVE')}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            >
                              <CheckCircle2 size={14} />
                              {t('Approve', 'အတည်ပြု')}
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              disabled={processingId === s.id}
                              onClick={() => {
                                setRejectTarget(s);
                                setRejectReason('');
                              }}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            >
                              <Ban size={14} />
                              {t('Reject', 'ပယ်ချ')}
                            </button>
                          </div>
                        ) : (
                          <div style={{ fontSize: 'var(--text-xs)' }}>
                            <span
                              className={`badge ${s.status === 'APPROVED' ? 'badge-success' : 'badge-danger'}`}
                            >
                              {s.status}
                            </span>
                            {s.reviewNote && (
                              <div style={{ color: 'var(--text-muted)', marginTop: 3 }}>
                                {s.reviewNote}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 'var(--space-md)' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                {t('Previous', 'ရှေ့')}
              </button>
              <span style={{ fontSize: 'var(--text-xs)', alignSelf: 'center', color: 'var(--text-muted)' }}>
                {page} / {totalPages}
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                {t('Next', 'နောက်')}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div className="modal-backdrop" onClick={() => setRejectTarget(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <div className="modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="heading-4">{t('Reject Payment Slip', 'ငွေလွှဲ Slip ပယ်ချရန်')}</h3>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setRejectTarget(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', margin: '0 0 12px' }}>
                {rejectTarget.storeName} • {rejectTarget.paymentProvider} ({rejectTarget.transactionRef})
              </p>
              <div className="input-group">
                <label className="input-label">{t('Rejection Reason (Shown to Store Owner)', 'ပယ်ချရသည့် အကြောင်းရင်း')} *</label>
                <textarea
                  className="input"
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder={t('e.g. Amount mismatch or transaction reference not found', 'ဥပမာ- ငွေပမာဏ မကိုက်ညီပါ သို့မဟုတ် ငွေလွှဲနံပါတ် မတွေ့ပါ')}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRejectTarget(null)}>
                {t('Cancel', 'မလုပ်တော့ပါ')}
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={!rejectReason.trim() || processingId === rejectTarget.id}
                onClick={() => void handleReview(rejectTarget, 'REJECT', rejectReason.trim())}
              >
                {t('Confirm Reject', 'ပယ်ချမည်')}
              </button>
            </div>
          </div>
        </div>
      )}

      <ImageLightboxModal
        isOpen={Boolean(previewImage)}
        src={previewImage?.src || ''}
        alt={previewImage?.title || 'Slip'}
        title={previewImage?.title}
        onClose={() => setPreviewImage(null)}
      />
    </>
  );
}
