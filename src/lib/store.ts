import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// ============================================
// ShwePOS Global State Management (Zustand)
// ============================================

export type Language = 'en' | 'mm';
export type Theme = 'dark' | 'light';
export type ThemeAccent = 'amber' | 'emerald' | 'blue' | 'indigo' | 'rose' | 'slate';

export interface ThemeAccentPreset {
  id: ThemeAccent;
  labelEn: string;
  labelMm: string;
  swatch: string;
}

export const THEME_ACCENTS: readonly ThemeAccentPreset[] = [
  { id: 'amber', labelEn: 'Shwe Gold', labelMm: 'ရွှေရောင်', swatch: '#D97706' },
  { id: 'emerald', labelEn: 'Emerald', labelMm: 'မြစိမ်း', swatch: '#059669' },
  { id: 'blue', labelEn: 'Ocean Blue', labelMm: 'အပြာရောင်', swatch: '#2563EB' },
  { id: 'indigo', labelEn: 'Indigo', labelMm: 'မဲနယ်ပြာ', swatch: '#4F46E5' },
  { id: 'rose', labelEn: 'Rose', labelMm: 'နှင်းဆီရောင်', swatch: '#E11D48' },
  { id: 'slate', labelEn: 'Slate', labelMm: 'ခဲရောင်', swatch: '#334155' },
] as const;

const VALID_ACCENT_SET = new Set<string>(THEME_ACCENTS.map((a) => a.id));

export function isValidThemeAccent(value: unknown): value is ThemeAccent {
  return typeof value === 'string' && VALID_ACCENT_SET.has(value);
}

interface AppState {
  language: Language;
  theme: Theme;
  accent: ThemeAccent;
  sidebarCollapsed: boolean;
  lowStockRefreshKey: number;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  setAccent: (accent: ThemeAccent) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebar: () => void;
  triggerLowStockRefresh: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      language: 'en',
      theme: 'light',
      accent: 'amber',
      sidebarCollapsed: false,
      lowStockRefreshKey: 0,
      setLanguage: (language) => set({ language }),
      toggleLanguage: () =>
        set((state) => ({ language: state.language === 'en' ? 'mm' : 'en' })),
      setTheme: (theme) => set({ theme }),
      toggleTheme: () =>
        set((state) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' })),
      setAccent: (accent) => set({ accent: isValidThemeAccent(accent) ? accent : 'amber' }),
      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
      toggleSidebar: () =>
        set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
      triggerLowStockRefresh: () =>
        set((state) => ({ lowStockRefreshKey: state.lowStockRefreshKey + 1 })),
    }),
    {
      name: 'shwepos-app-store',
      partialize: (state) => ({
        language: state.language,
        theme: state.theme,
        accent: state.accent,
        sidebarCollapsed: state.sidebarCollapsed,
      }),
    }
  )
);
