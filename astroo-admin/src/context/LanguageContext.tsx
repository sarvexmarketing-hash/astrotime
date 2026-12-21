'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '@/lib/api-client';

export type LangCode = 'en' | 'hi' | 'te' | 'ta';

export const SUPPORTED_LANGUAGES: { code: LangCode; label: string; nativeLabel: string }[] = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்' },
];

const ADMIN_TRANSLATIONS: Record<LangCode, Record<string, string>> = {
  en: {
    'admin.title': 'Astrotime Global Admin',
    'admin.vendors': 'Vendor Management',
    'admin.verification': 'Pending Verification',
    'admin.settings': 'Platform Settings',
    'admin.approved': 'Approved Vendors',
    'admin.rejected': 'Rejected Vendors',
    'admin.suspended': 'Suspended Vendors',
    'admin.view_details': 'View Details',
    'admin.approve': 'Approve',
    'admin.reject': 'Reject',
    'admin.suspend': 'Suspend',
    'admin.search_placeholder': 'Search users, astrologers, transactions...',
  },
  hi: {
    'admin.title': 'एस्ट्रो टाइम ग्लोबल एडमिन',
    'admin.vendors': 'विक्रेता / ज्योतिषी प्रबंधन',
    'admin.verification': 'लंबित सत्यापन',
    'admin.settings': 'प्लेटफ़ॉर्म सेटिंग्स',
    'admin.approved': 'स्वीकृत ज्योतिषी',
    'admin.rejected': 'अस्वीकृत ज्योतिषी',
    'admin.suspended': 'निलंबित ज्योतिषी',
    'admin.view_details': 'विवरण देखें',
    'admin.approve': 'स्वीकृत करें',
    'admin.reject': 'अस्वीकार करें',
    'admin.suspend': 'निलंबित करें',
    'admin.search_placeholder': 'उपयोगकर्ता, ज्योतिषी या लेनदेन खोजें...',
  },
  te: {
    'admin.title': 'ఆస్ట్రోటైమ్ గ్లోబల్ అడ్మిన్',
    'admin.vendors': 'వెండర్ నిర్వహణ',
    'admin.verification': 'పెండింగ్ ధృవీకరణ',
    'admin.settings': 'ప్లాట్‌ఫారమ్ సెట్టింగ్స్',
    'admin.approved': 'ఆమోదించబడిన వెండర్లు',
    'admin.rejected': 'తిరస్కరించబడిన వెండర్లు',
    'admin.suspended': 'సస్పెండ్ చేయబడిన వెండర్లు',
    'admin.view_details': 'వివరాలు చూడండి',
    'admin.approve': 'ఆమోదించు',
    'admin.reject': 'తిరస్కరించు',
    'admin.suspend': 'సస్పెండ్ చేయి',
    'admin.search_placeholder': 'వినియోగదారులు, జ్యోతిష్కులను వెతకండి...',
  },
  ta: {
    'admin.title': 'ஆஸ்ட்ரோடைம் குளோபல் நிர்வாகம்',
    'admin.vendors': 'விற்பனையாளர் மேலாண்மை',
    'admin.verification': 'நிலுவையில் உள்ள சரிபார்ப்பு',
    'admin.settings': 'தள அமைப்புகள்',
    'admin.approved': 'அங்கீகரிக்கப்பட்டவர்கள்',
    'admin.rejected': 'நிராகரிக்கப்பட்டவர்கள்',
    'admin.suspended': 'இடைநீக்கப்பட்டவர்கள்',
    'admin.view_details': 'விவரங்களைப் பார்க்கவும்',
    'admin.approve': 'அங்கீகரி',
    'admin.reject': 'நிராகரி',
    'admin.suspend': 'இடைநீக்கு',
    'admin.search_placeholder': 'பயனர்கள், ஜோதிடர்களைத் தேடுங்கள்...',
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
    (key: string, fb?: string) => ADMIN_TRANSLATIONS[lang]?.[key] || ADMIN_TRANSLATIONS.en[key] || fb || key,
    [lang]
  );

  return <LanguageContext.Provider value={{ lang, setLang, t }}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}
