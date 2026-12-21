'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { LangCode, SUPPORTED_LANGUAGES, translateKey } from '../lib/i18n';
import { api } from '../lib/api-client';

interface LanguageContextValue {
  lang: LangCode;
  setLang: (next: LangCode) => Promise<void>;
  cycleLang: () => Promise<void>;
  t: (key: string, fallback?: string) => string;
  currentLangMeta: (typeof SUPPORTED_LANGUAGES)[number];
}

const STORAGE_KEY = 'astrotime_preferred_language_v1';

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'en',
  setLang: async () => {},
  cycleLang: async () => {},
  t: (k, fb) => fb || k,
  currentLangMeta: SUPPORTED_LANGUAGES[0],
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<LangCode>('en');

  useEffect(() => {
    try {
      const saved = (localStorage.getItem(STORAGE_KEY) || '').toLowerCase() as LangCode;
      if (['en', 'hi', 'te', 'ta'].includes(saved)) {
        setLangState(saved);
        if (typeof document !== 'undefined') {
          document.documentElement.lang = saved;
        }
      }
    } catch {
      // ignore storage failure
    }
  }, []);

  const setLang = useCallback(async (next: LangCode) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
      if (typeof document !== 'undefined') {
        document.documentElement.lang = next;
      }
    } catch {
      // ignore
    }
    try {
      const token =
        typeof window !== 'undefined' ? localStorage.getItem('astrotime_auth_token') : null;
      if (token && !token.startsWith('demo_')) {
        await api.put('/users/me/language', { language: next });
      }
    } catch {
      // keep local preference even if unauthenticated or offline
    }
  }, []);

  const cycleLang = useCallback(async () => {
    const idx = SUPPORTED_LANGUAGES.findIndex((item) => item.code === lang);
    const nextItem = SUPPORTED_LANGUAGES[(idx + 1) % SUPPORTED_LANGUAGES.length];
    await setLang(nextItem.code);
  }, [lang, setLang]);

  const t = useCallback((key: string, fallback?: string) => translateKey(lang, key, fallback), [lang]);
  const currentLangMeta = SUPPORTED_LANGUAGES.find((l) => l.code === lang) || SUPPORTED_LANGUAGES[0];

  return (
    <LanguageContext.Provider value={{ lang, setLang, cycleLang, t, currentLangMeta }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
