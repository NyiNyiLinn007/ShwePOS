'use client';

import { useEffect, useState } from 'react';
import { useAppStore } from '@/lib/store';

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
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-accent', accent || 'amber');
    document.documentElement.lang = language === 'mm' ? 'my' : 'en';
  }, [hydrated, theme, accent, language]);

  return <>{children}</>;
}
