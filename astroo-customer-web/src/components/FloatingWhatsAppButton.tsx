'use client';

import React, { useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { api } from '@/lib/api-client';
import { useLanguage } from '@/context/LanguageContext';

export function extractValidWhatsAppDigits(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[^\d+]/g, '');
  if (!cleaned) return null;
  const hasPlus = cleaned.startsWith('+');
  let digits = cleaned.replace(/^\+/, '');
  if (digits.length === 10 && !hasPlus) {
    digits = `91${digits}`;
  }
  if (!/^\d{10,15}$/.test(digits)) return null;
  return digits;
}

interface FloatingWhatsAppProps {
  mode: 'store' | 'vendor';
  whatsappNumber?: string | null;
  vendorName?: string;
}

export default function FloatingWhatsAppButton({
  mode,
  whatsappNumber,
  vendorName,
}: FloatingWhatsAppProps) {
  const { t } = useLanguage();
  const [storeConfig, setStoreConfig] = useState<{ digits: string | null; message: string }>({
    digits: null,
    message: 'Hello, I am interested in your astrology services on Astrotime Global.',
  });

  useEffect(() => {
    if (mode !== 'store') return;
    api
      .get('/platform/public-config')
      .then((res) => {
        const sw = res?.data?.store_whatsapp;
        if (sw) {
          const digits = extractValidWhatsAppDigits(sw.whatsapp_number);
          setStoreConfig({
            digits,
            message:
              sw.default_message ||
              'Hello, I am interested in your astrology services on Astrotime Global.',
          });
        }
      })
      .catch(() => {});
  }, [mode]);

  const targetDigits =
    mode === 'vendor' ? extractValidWhatsAppDigits(whatsappNumber) : storeConfig.digits;

  if (!targetDigits) return null;

  const prefilledText =
    mode === 'vendor'
      ? 'Hello, I found your profile on Astrotime Global. I would like to know more about your services.'
      : storeConfig.message;

  const waUrl = `https://wa.me/${targetDigits}?text=${encodeURIComponent(prefilledText)}`;
  const tooltip =
    mode === 'vendor'
      ? `${t('wa.vendor_btn')}${vendorName ? ` (${vendorName})` : ''}`
      : t('wa.store_title');

  return (
    <a
      href={waUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={tooltip}
      title={tooltip}
      className="fixed bottom-20 md:bottom-6 right-5 z-40 group flex items-center gap-2.5 pl-3.5 pr-4 py-3 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white shadow-[0_8px_24px_rgba(37,211,102,0.4)] border-2 border-white/80 transition-all hover:scale-105 active:scale-95"
    >
      <MessageCircle className="w-5 h-5 fill-white text-[#25D366] shrink-0" />
      <span className="text-xs sm:text-sm font-extrabold whitespace-nowrap">
        {mode === 'vendor' ? t('wa.vendor_btn') : 'WhatsApp'}
      </span>
    </a>
  );
}
