'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { formatDateTime } from '@/lib/utils';
import type { AdminFeedbackDTO } from '@/services/feedbackService';
import {
  CheckCircle2,
  Loader2,
  MessageSquare,
  Star,
  X,
  ZoomIn,
} from '@/components/ui/Icons';
import { ImageLightboxModal } from '@/components/ui/ImageLightboxModal';
import {
  FEEDBACK_CATEGORY_OPTIONS,
  FEEDBACK_STATUS_OPTIONS,
  getFeedbackCategoryLabel,
  getFeedbackStatusBadgeClass,
  getFeedbackStatusLabel,
} from '@/components/feedback/feedbackHelpers';

interface AdminFeedbackTabProps {
  onFeedbackUpdated: () => void;
}

export function AdminFeedbackTab({ onFeedbackUpdated }: AdminFeedbackTabProps) {
  const { language, t } = useI18n();
  const { addToast } = useToast();

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [newCount, setNewCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<AdminFeedbackDTO[]>([]);

  const [activeItem, setActiveItem] = useState<AdminFeedbackDTO | null>(null);
  const [replyStatus, setReplyStatus] = useState('REVIEWED');
  const [replyText, setReplyText] = useState('');
  const [saving, setSaving] = useState(false);
  const [previewImage, setPreviewImage] = useState<{ src: string; title: string } | null>(null);

  const fetchFeedbacks = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        status: statusFilter,
        category: categoryFilter,
        page: String(page),
        limit: '25',
      });
      const res = await fetch(`/api/admin/feedback?${qs.toString()}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        addToast(json.error || t('Failed to load feedback inbox', 'အကြံပြုစာများ ဖတ်မရပါ'), 'error');
        return;
      }
      setItems(json.items ?? []);
      setNewCount(json.newCount ?? 0);
      setTotalPages(json.pagination?.totalPages ?? 1);
    } catch {
      addToast(t('Network error loading feedback inbox', 'ကွန်ရက်ချို့ယွင်းမှု ဖြစ်ပွားပါသည်'), 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, categoryFilter, page, addToast, t]);

  useEffect(() => {
    void fetchFeedbacks();
  }, [fetchFeedbacks]);

  function openReplyModal(item: AdminFeedbackDTO) {
    setActiveItem(item);
    setReplyStatus(item.status === 'NEW' ? 'REVIEWED' : item.status);
    setReplyText(item.adminReply ?? '');
  }

  async function handleSaveReply(e: React.FormEvent) {
    e.preventDefault();
    if (!activeItem) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/feedback/${encodeURIComponent(activeItem.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: replyStatus,
          adminReply: replyText.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        addToast(json.error || t('Failed to save reply', 'ပြန်ကြားချက် သိမ်းမရပါ'), 'error');
        return;
      }
      addToast(t('Feedback updated successfully', 'အကြံပြုစာ အခြေအနေ ပြင်ဆင်ပြီးပါပြီ'), 'success');
      setActiveItem(null);
      await fetchFeedbacks();
      onFeedbackUpdated();
    } catch {
      addToast(t('Network error saving reply', 'ကွန်ရက်ချို့ယွင်းမှု ဖြစ်ပွားပါသည်'), 'error');
    } finally {
      setSaving(false);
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
            {(['ALL', 'NEW', 'REVIEWED', 'PLANNED', 'RESOLVED', 'CLOSED'] as const).map((st) => (
              <button
                key={st}
                type="button"
                className={`btn btn-sm ${statusFilter === st ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => {
                  setPage(1);
                  setStatusFilter(st);
                }}
              >
                {st === 'ALL' ? t('All', 'အားလုံး') : getFeedbackStatusLabel(st, language)}
                {st === 'NEW' && newCount > 0 ? ` (${newCount})` : ''}
              </button>
            ))}
          </div>

          <select
            className="input"
            style={{ width: 210 }}
            value={categoryFilter}
            onChange={(e) => {
              setPage(1);
              setCategoryFilter(e.target.value);
            }}
          >
            <option value="ALL">{t('All Categories', 'အမျိုးအစားအားလုံး')}</option>
            {FEEDBACK_CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {language === 'mm' ? opt.mm : opt.en}
              </option>
            ))}
          </select>
        </div>

        <div className="glass-card" style={{ padding: 'var(--space-md)' }}>
          {loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 36 }}>
              <Loader2 size={22} className="spin" />
            </div>
          ) : items.length === 0 ? (
            <div className="empty-state" style={{ padding: 36 }}>
              <div className="empty-state-title">
                {t('No store owner feedback yet', 'ဆိုင်ပိုင်ရှင် အကြံပြုစာ မရှိသေးပါ')}
              </div>
            </div>
          ) : (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t('Date', 'ရက်စွဲ')}</th>
                    <th>{t('Store & Owner', 'ဆိုင်နှင့် ပိုင်ရှင်')}</th>
                    <th>{t('Category / Rating', 'အမျိုးအစား')}</th>
                    <th>{t('Subject & Message', 'အကြံပြုစာ')}</th>
                    <th>{t('Status', 'အခြေအနေ')}</th>
                    <th style={{ textAlign: 'right' }}>{t('Action', 'လုပ်ဆောင်ချက်')}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td style={{ fontSize: 'var(--text-xs)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                        {formatDateTime(item.createdAt)}
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 600 }}>{item.storeName}</span>
                          <span className="badge badge-neutral" style={{ fontSize: 10 }}>
                            {item.storePlanCode}
                          </span>
                        </div>
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                          {item.submittedByName} ({item.submittedByEmail})
                        </div>
                        {item.contactPhone && (
                          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                            {item.contactPhone}
                          </div>
                        )}
                      </td>
                      <td>
                        <div>
                          <span className="badge badge-neutral" style={{ fontSize: 10 }}>
                            {getFeedbackCategoryLabel(item.category, language)}
                          </span>
                        </div>
                        {item.rating && (
                          <div style={{ fontSize: 11, color: 'var(--primary)', marginTop: 4, display: 'inline-flex', alignItems: 'center', gap: 3, fontWeight: 600 }}>
                            <Star size={11} fill="currentColor" />
                            {item.rating} / 5
                          </div>
                        )}
                      </td>
                      <td style={{ maxWidth: 340 }}>
                        <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{item.subject}</div>
                        <div
                          style={{
                            fontSize: 'var(--text-xs)',
                            color: 'var(--text-muted)',
                            marginTop: 2,
                            whiteSpace: 'pre-wrap',
                            display: '-webkit-box',
                            WebkitLineClamp: 3,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {item.message}
                        </div>
                        {item.screenshot && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '2px 6px', fontSize: 11, marginTop: 4 }}
                            onClick={() => setPreviewImage({ src: item.screenshot!, title: `${item.storeName} — ${item.subject}` })}
                          >
                            <ZoomIn size={12} /> {t('Screenshot', 'ပုံကြည့်')}
                          </button>
                        )}
                        {item.adminReply && (
                          <div style={{ fontSize: 11, color: 'var(--success)', marginTop: 4, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <CheckCircle2 size={11} />
                            {t('Replied', 'ပြန်ကြားပြီး')}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className={`badge ${getFeedbackStatusBadgeClass(item.status)}`}>
                          {getFeedbackStatusLabel(item.status, language)}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => openReplyModal(item)}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                        >
                          <MessageSquare size={13} />
                          {t('Review / Reply', 'ကြည့် / ပြန်ကြား')}
                        </button>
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
                {t('Prev', 'ရှေ့')}
              </button>
              <span style={{ fontSize: 'var(--text-xs)', alignSelf: 'center' }}>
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

      {/* Review & Reply Modal */}
      {activeItem && (
        <div className="modal-backdrop" onClick={() => setActiveItem(null)} role="dialog" aria-modal="true">
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560, width: '95vw' }}>
            <div className="modal-header">
              <div>
                <h3 className="modal-title">{activeItem.subject}</h3>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
                  {activeItem.storeName} • {activeItem.submittedByName} ({activeItem.submittedByEmail})
                </div>
              </div>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setActiveItem(null)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveReply}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
                <div
                  style={{
                    padding: 'var(--space-md)',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: 'var(--text-sm)',
                    whiteSpace: 'pre-wrap',
                    lineHeight: 1.6,
                  }}
                >
                  {activeItem.message}
                </div>

                {activeItem.screenshot && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                    onClick={() => setPreviewImage({ src: activeItem.screenshot!, title: activeItem.subject })}
                  >
                    <ZoomIn size={14} /> {t('Preview Attached Screenshot', 'ထည့်ထားသော Screenshot ကြည့်မည်')}
                  </button>
                )}

                <div className="input-group">
                  <label className="input-label">{t('Status', 'အခြေအနေ')}</label>
                  <select
                    className="input"
                    value={replyStatus}
                    onChange={(e) => setReplyStatus(e.target.value)}
                  >
                    {FEEDBACK_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {language === 'mm' ? opt.mm : opt.en}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="input-group">
                  <label className="input-label">
                    {t('Reply to Store Owner (Visible on their /feedback page)', 'ဆိုင်ပိုင်ရှင်ထံ ပြန်ကြားစာ')}
                  </label>
                  <textarea
                    className="input"
                    rows={4}
                    maxLength={2000}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={t('Write a response or update for this store owner...', 'ဆိုင်ပိုင်ရှင်ထံ ပြန်ကြားမည့် စာသား ရေးသားပါ...')}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setActiveItem(null)}>
                  {t('Cancel', 'မလုပ်တော့ပါ')}
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? t('Saving...', 'သိမ်းနေသည်...') : t('Save Reply & Status', 'သိမ်းဆည်းမည်')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ImageLightboxModal
        isOpen={Boolean(previewImage)}
        src={previewImage?.src || ''}
        alt={previewImage?.title || 'Screenshot'}
        title={previewImage?.title}
        onClose={() => setPreviewImage(null)}
      />
    </>
  );
}
