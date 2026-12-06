export const FEEDBACK_CATEGORY_OPTIONS = [
  {
    value: 'SUGGESTION',
    en: 'Software Suggestion',
    mm: 'ဆော့ဖ်ဝဲ အကြံပြုချက်',
  },
  {
    value: 'FEATURE_REQUEST',
    en: 'New Feature Request',
    mm: 'လုပ်ဆောင်ချက်အသစ် တောင်းဆိုမှု',
  },
  {
    value: 'BUG_REPORT',
    en: 'Bug / Issue Report',
    mm: 'အမှားအယွင်း သတင်းပို့ရန်',
  },
  {
    value: 'BILLING_SUPPORT',
    en: 'Billing / Account Help',
    mm: 'ငွေပေးချေမှု / အကောင့် အကူအညီ',
  },
  {
    value: 'OTHER',
    en: 'Other',
    mm: 'အခြား',
  },
] as const;

export const FEEDBACK_STATUS_OPTIONS = [
  { value: 'NEW', en: 'New', mm: 'အသစ်' },
  { value: 'REVIEWED', en: 'Reviewed', mm: 'စစ်ဆေးပြီး' },
  { value: 'PLANNED', en: 'Planned', mm: 'ထည့်သွင်းရန် စီစဉ်ထား' },
  { value: 'RESOLVED', en: 'Resolved', mm: 'ဖြေရှင်းပြီး' },
  { value: 'CLOSED', en: 'Closed', mm: 'ပိတ်သိမ်းပြီး' },
] as const;

export function getFeedbackCategoryLabel(category: string, language: 'en' | 'mm'): string {
  const found = FEEDBACK_CATEGORY_OPTIONS.find((opt) => opt.value === category);
  if (!found) return category;
  return language === 'mm' ? found.mm : found.en;
}

export function getFeedbackStatusLabel(status: string, language: 'en' | 'mm'): string {
  const found = FEEDBACK_STATUS_OPTIONS.find((opt) => opt.value === status);
  if (!found) return status;
  return language === 'mm' ? found.mm : found.en;
}

export function getFeedbackStatusBadgeClass(status: string): string {
  switch (status) {
    case 'NEW':
      return 'badge-primary';
    case 'REVIEWED':
      return 'badge-warning';
    case 'PLANNED':
      return 'badge-info';
    case 'RESOLVED':
      return 'badge-success';
    case 'CLOSED':
    default:
      return 'badge-neutral';
  }
}
