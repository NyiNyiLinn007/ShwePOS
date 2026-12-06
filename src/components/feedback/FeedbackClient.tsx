'use client';

import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { resizeImageToDataUrl } from '@/lib/image';
import { formatDateTime } from '@/lib/utils';
import type { StoreFeedbackDTO } from '@/services/feedbackService';
import {
  CheckCircle2,
  MessageSquare,
  Send,
  Star,
  Upload,
  X,
  ZoomIn,
} from '@/components/ui/Icons';
import { ImageLightboxModal } from '@/components/ui/ImageLightboxModal';
import {
  FEEDBACK_CATEGORY_OPTIONS,
  getFeedbackCategoryLabel,
  getFeedbackStatusBadgeClass,
  getFeedbackStatusLabel,
} from '@/components/feedback/feedbackHelpers';

interface FeedbackClientProps {
  initialItems: StoreFeedbackDTO[];
  storeName: string;
  defaultPhone?: string | null;
}

export function FeedbackClient({
  initialItems,
  storeName,
  defaultPhone = '',
}: FeedbackClientProps) {
  const { language, t } = useI18n();
  const { addToast } = useToast();

  const [items, setItems] = useState<StoreFeedbackDTO[]>(initialItems);
  const [category, setCategory] = useState<string>('SUGGESTION');
  const [rating, setRating] = useState<number>(5);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [contactPhone, setContactPhone] = useState(defaultPhone || '');
  const [screenshot, setScreenshot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [previewImage, setPreviewImage] = useState<{ src: string; title: string } | null>(null);

  async function handleScreenshot(file?: File) {
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, {
        maxSize: 960,
        mimeType: 'image/webp',
        quality: 0.78,
        maxChars: 280_000,
      });
      setScreenshot(dataUrl);
    } catch {
      addToast(t('Failed to process screenshot image', 'ပုံဖတ်မရပါ'), 'error');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (subject.trim().length < 3) {
      addToast(t('Please enter a brief subject (at least 3 characters)', 'ခေါင်းစဉ် အနည်းဆုံး စာလုံး ၃ လုံး ထည့်ပါ'), 'error');
      return;
    }
    if (message.trim().length < 10) {
      addToast(t('Please enter your suggestion details (at least 10 characters)', 'အကြံပြုစာ အနည်းဆုံး စာလုံး ၁၀ လုံး ထည့်ပါ'), 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          rating: rating > 0 ? rating : null,
          subject: subject.trim(),
          message: message.trim(),
          contactPhone: contactPhone.trim() || null,
          screenshot: screenshot || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        addToast(json.error || t('Failed to send feedback', 'အကြံပြုစာ ပို့မရပါ'), 'error');
        return;
      }

      setItems((prev) => [json as StoreFeedbackDTO, ...prev]);
      setSubject('');
      setMessage('');
      setScreenshot('');
      addToast(
        t(
          'Thank you! Your feedback has been sent directly to the ShwePOS Admin team.',
          'ကျေးဇူးတင်ပါသည်! သင်၏ အကြံပြုစာကို ShwePOS Admin အဖွဲ့ထံ ပေးပို့ပြီးပါပြီ။'
        ),
        'success'
      );
    } catch {
      addToast(t('Network error sending feedback', 'ကွန်ရက်ချို့ယွင်းမှု ဖြစ်ပွားပါသည်'), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <MessageSquare size={22} strokeWidth={1.75} style={{ color: 'var(--primary)' }} />
            {t('Software Feedback & Suggestions', 'ဆော့ဖ်ဝဲ အကြံပြုစာ ပေးပို့ရန်')}
          </h1>
          <p className="page-subtitle mm-text">
            {t(
              `Share ideas, request new features, or report issues directly to the ShwePOS team for ${storeName}.`,
              `${storeName} အတွက် လိုအပ်သော လုပ်ဆောင်ချက်အသစ်များ တောင်းဆိုခြင်း၊ အကြံပြုခြင်းနှင့် အမှားအယွင်း သတင်းပို့ခြင်းများကို Admin ထံ တိုက်ရိုက်ပေးပို့နိုင်ပါသည်။`
            )}
          </p>
        </div>
      </div>

      <div
        className="page-body"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: 'var(--space-lg)',
          alignItems: 'start',
        }}
      >
        {/* Left: Send Feedback Form */}
        <form
          onSubmit={handleSubmit}
          className="glass-card"
          style={{ padding: 'var(--space-lg)', display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}
        >
          <div>
            <h2 className="heading-4" style={{ margin: 0 }}>
              {t('Send Message to Platform Admin', 'Admin ထံ အကြံပြုစာ ပေးပို့မည်')}
            </h2>
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 4 }}>
              {t(
                'Every submission is reviewed by our product team and replies appear right here.',
                'ပေးပို့သော အကြံပြုစာတိုင်းကို Admin မှ စစ်ဆေးပြီး ပြန်ကြားချက်ကို ဤစာမျက်နှာတွင် ကြည့်ရှုနိုင်ပါမည်။'
              )}
            </p>
          </div>

          <div className="input-group">
            <label className="input-label">{t('Feedback Category', 'အကြောင်းအရာ အမျိုးအစား')}</label>
            <select
              className="input"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {FEEDBACK_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {language === 'mm' ? opt.mm : opt.en}
                </option>
              ))}
            </select>
          </div>

          <div className="input-group">
            <label className="input-label">{t('Overall Satisfaction (Optional)', 'ဆော့ဖ်ဝဲ အသုံးပြုရမှု အဆင့်သတ်မှတ်ချက်')}</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {[1, 2, 3, 4, 5].map((starVal) => {
                const filled = starVal <= rating;
                return (
                  <button
                    key={starVal}
                    type="button"
                    className="btn btn-ghost btn-icon btn-sm"
                    onClick={() => setRating(starVal)}
                    aria-label={`${starVal} / 5`}
                    style={{
                      color: filled ? 'var(--primary)' : 'var(--text-muted)',
                      padding: 4,
                    }}
                  >
                    <Star size={18} strokeWidth={1.75} fill={filled ? 'currentColor' : 'none'} />
                  </button>
                );
              })}
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginLeft: 4 }}>
                {rating} / 5
              </span>
            </div>
          </div>

          <div className="input-group">
            <label className="input-label">{t('Subject', 'ခေါင်းစဉ်')} *</label>
            <input
              type="text"
              className="input"
              maxLength={120}
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={t(
                'e.g. Add Viber receipt sharing or monthly profit chart filter',
                'ဥပမာ - ဘောင်ချာ Viber ပို့သည့်စနစ် ထည့်ပေးစေလိုပါသည်'
              )}
            />
          </div>

          <div className="input-group">
            <label className="input-label">{t('Details / Suggestion', 'အသေးစိတ် အကြံပြုစာ')} *</label>
            <textarea
              className="input"
              rows={5}
              maxLength={2000}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={t(
                'Describe what you would like improved or any problem you encountered...',
                'ထပ်တိုးစေချင်သော လုပ်ဆောင်ချက် သို့မဟုတ် တွေ့ကြုံရသော အခက်အခဲကို အသေးစိတ် ရေးသားပေးပါ...'
              )}
              style={{ resize: 'vertical', minHeight: 110 }}
            />
          </div>

          <div className="input-group">
            <label className="input-label">{t('Contact Phone / Viber (Optional)', 'ပြန်လည်ဆက်သွယ်ရန် ဖုန်း / Viber (မထည့်လည်းရ)')}</label>
            <input
              type="tel"
              className="input"
              maxLength={40}
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="09-xxxxxxxxx"
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Upload size={14} />
              {screenshot ? t('Change Screenshot', 'ပုံပြောင်းမည်') : t('Attach Screenshot (Optional)', 'Screenshot ပုံထည့်မည် (မထည့်လည်းရ)')}
              <input
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => void handleScreenshot(e.target.files?.[0])}
              />
            </label>
            {screenshot && (
              <>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setPreviewImage({ src: screenshot, title: t('Attached Screenshot', 'ထည့်ထားသော Screenshot') })}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  <ZoomIn size={14} />
                  {t('Preview', 'ကြည့်မည်')}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setScreenshot('')}
                  style={{ color: 'var(--danger)' }}
                  aria-label={t('Remove', 'ဖယ်ရှားမည်')}
                >
                  <X size={14} />
                </button>
              </>
            )}
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
          >
            <Send size={15} strokeWidth={1.75} />
            {submitting ? t('Sending...', 'ပေးပို့နေသည်...') : t('Send Feedback to Admin', 'Admin ထံ ပေးပို့မည်')}
          </button>
        </form>

        {/* Right: Submitted Feedback History */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)', display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <h2 className="heading-4" style={{ margin: 0 }}>
              {t('Your Submitted Feedback', 'ပေးပို့ထားသော အကြံပြုစာများ')}
            </h2>
            <span className="badge badge-neutral">{items.length}</span>
          </div>

          {items.length === 0 ? (
            <div className="empty-state" style={{ padding: '32px 16px' }}>
              <div className="empty-state-title">
                {t('No feedback submitted yet', 'အကြံပြုစာ မပို့ရသေးပါ')}
              </div>
              <p className="empty-state-text">
                {t(
                  'Use the form on the left to send suggestions or feature requests to the ShwePOS Admin team.',
                  'ဘယ်ဘက်ရှိ ဖောင်မှတစ်ဆင့် ဆော့ဖ်ဝဲ အကြံပြုစာများ ပေးပို့နိုင်ပါသည်။'
                )}
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {items.map((item) => (
                <div
                  key={item.id}
                  style={{
                    padding: 'var(--space-md)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-tertiary)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      <span className="badge badge-neutral" style={{ fontSize: 10 }}>
                        {getFeedbackCategoryLabel(item.category, language)}
                      </span>
                      <span className={`badge ${getFeedbackStatusBadgeClass(item.status)}`} style={{ fontSize: 10 }}>
                        {getFeedbackStatusLabel(item.status, language)}
                      </span>
                      {item.rating && (
                        <span style={{ fontSize: 11, color: 'var(--primary)', display: 'inline-flex', alignItems: 'center', gap: 2, fontWeight: 600 }}>
                          <Star size={11} fill="currentColor" />
                          {item.rating}/5
                        </span>
                      )}
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                      {formatDateTime(item.createdAt)}
                    </span>
                  </div>

                  <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>{item.subject}</div>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
                    {item.message}
                  </p>

                  {item.screenshot && (
                    <div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ padding: '2px 6px', fontSize: 11 }}
                        onClick={() => setPreviewImage({ src: item.screenshot!, title: item.subject })}
                      >
                        <ZoomIn size={12} /> {t('View Screenshot', 'ပုံကြည့်မည်')}
                      </button>
                    </div>
                  )}

                  {item.adminReply && (
                    <div
                      style={{
                        marginTop: 4,
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border-default)',
                        borderLeft: '3px solid var(--primary)',
                      }}
                    >
                      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 4 }}>
                        <CheckCircle2 size={12} />
                        {t('ShwePOS Admin Reply', 'ShwePOS Admin ပြန်ကြားချက်')}
                        {item.repliedAt && (
                          <span style={{ fontWeight: 400, color: 'var(--text-muted)', marginLeft: 'auto' }}>
                            {formatDateTime(item.repliedAt)}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-primary)', whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
                        {item.adminReply}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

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
