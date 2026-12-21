'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api-client';

export type LangCode = 'en' | 'hi' | 'te' | 'ta';

export const SUPPORTED_LANGUAGES: { code: LangCode; label: string; nativeLabel: string }[] = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்' },
];

const VENDOR_TRANSLATIONS: Record<LangCode, Record<string, string>> = {
  en: {
    'header.title': 'Astrologer Command Center',
    'header.subtitle': 'Live consultation dispatch & queue',
    'status.online': 'Accepting Consultations',
    'status.offline': 'Offline',
    'status.go_online': 'Go Online',
    'status.go_offline': 'Go Offline',
    'nav.dashboard': 'Dashboard',
    'nav.requests': 'Consultation Queue',
    'nav.earnings': 'Earnings & ₹1 Chat',
    'nav.profile': 'Profile & WhatsApp',
  },
  hi: {
    'header.title': 'ज्योतिषी कमांड सेंटर',
    'header.subtitle': 'लाइव परामर्श कतार एवं प्रबंधन',
    'status.online': 'परामर्श के लिए उपलब्ध',
    'status.offline': 'ऑफ़लाइन',
    'status.go_online': 'ऑनलाइन जाएं',
    'status.go_offline': 'ऑफ़लाइन जाएं',
    'nav.dashboard': 'डैशबोर्ड',
    'nav.requests': 'परामर्श कतार',
    'nav.earnings': 'कमाई और ₹1 चैट',
    'nav.profile': 'प्रोफ़ाइल और WhatsApp',
  },
  te: {
    'header.title': 'జ్యోతిష్కుల కమాండ్ సెంటర్',
    'header.subtitle': 'లైవ్ సంప్రదింపుల క్యూ',
    'status.online': 'సంప్రదింపులకు సిద్ధం',
    'status.offline': 'ఆఫ్‌లైన్',
    'status.go_online': 'ఆన్‌లైన్ వెళ్ళండి',
    'status.go_offline': 'ఆఫ్‌లైన్ వెళ్ళండి',
    'nav.dashboard': 'డ్యాష్‌బోర్డ్',
    'nav.requests': 'క్యూ జాబితా',
    'nav.earnings': 'సంపాదన & ₹1 చాట్',
    'nav.profile': 'ప్రొఫైల్ & WhatsApp',
  },
  ta: {
    'header.title': 'ஜோதிடர் கட்டுப்பாட்டு மையம்',
    'header.subtitle': 'நேரடி ஆலோசனை வரிசை',
    'status.online': 'ஆலோசனைக்கு தயார்',
    'status.offline': 'ஆஃப்லைன்',
    'status.go_online': 'ஆன்லைன் செல்லவும்',
    'status.go_offline': 'ஆஃப்லைன் செல்லவும்',
    'nav.dashboard': 'முகப்பு',
    'nav.requests': 'ஆலோசனை வரிசை',
    'nav.earnings': 'வருமானம் & ₹1 அரட்டை',
    'nav.profile': 'சுயவிவரம் & WhatsApp',
  },
};

const STORAGE_KEY = 'astrotime_preferred_language_v1';

const LanguageContext = createContext<{
  lang: LangCode;
  setLang: (next: LangCode) => Promise<void>;
  t: (key: string, fb?: string) => string;
}>({
  lang: 'en',
  setLang: async () => {},
  t: (k, fb) => fb || k,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<LangCode>('en');

  useEffect(() => {
    try {
      const saved = (localStorage.getItem(STORAGE_KEY) || '').toLowerCase() as LangCode;
      if (['en', 'hi', 'te', 'ta'].includes(saved)) {
        setLangState(saved);
      }
    } catch {}
  }, []);

  const setLang = useCallback(async (next: LangCode) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
      await api.put('/users/me/language', { language: next }).catch(() => {});
    } catch {}
  }, []);

  const t = useCallback(
    (key: string, fb?: string) => VENDOR_TRANSLATIONS[lang]?.[key] || VENDOR_TRANSLATIONS.en[key] || fb || key,
    [lang]
  );

  return <LanguageContext.Provider value={{ lang, setLang, t }}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}
