'use client';

import { useEffect, useState } from 'react';
import { getThemeMetaColor, useAppStore } from '@/lib/store';

function syncMetaThemeColor(color: string) {
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', color);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useAppStore((s) => s.theme);
  const accent = useAppStore((s) => s.accent);
  const language = useAppStore((s) => s.language);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const persistApi = useAppStore.persist;
    if (!persistApi || persistApi.hasHydrated()) {
      setHydrated(true);
      return;
    }
    return persistApi.onFinishHydration(() => {
      setHydrated(true);
    });
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const safeAccent = accent || 'amber';
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-accent', safeAccent);
    document.documentElement.lang = language === 'mm' ? 'my' : 'en';
    syncMetaThemeColor(getThemeMetaColor(safeAccent, theme));
  }, [hydrated, theme, accent, language]);

  return <>{children}</>;
}
