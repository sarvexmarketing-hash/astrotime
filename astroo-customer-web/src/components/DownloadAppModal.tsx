'use client';

import React, { useEffect, useState } from 'react';
import { X, Smartphone, ExternalLink, Sparkles, Clock } from 'lucide-react';
import { api } from '@/lib/api-client';
import { useLanguage } from '@/context/LanguageContext';

interface AppDownloadsConfig {
  android_url: string;
  ios_url: string;
  android_coming_soon: boolean;
  ios_coming_soon: boolean;
}

export default function DownloadAppModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const [config, setConfig] = useState<AppDownloadsConfig>({
    android_url: '',
    ios_url: '',
    android_coming_soon: true,
    ios_coming_soon: true,
  });
  const [comingSoonPlatform, setComingSoonPlatform] = useState<'android' | 'ios' | null>(null);

  useEffect(() => {
    if (!open) {
      setComingSoonPlatform(null);
      return;
    }
    api
      .get('/platform/public-config')
      .then((res) => {
        const dl = res?.data?.app_downloads;
        if (dl) {
          setConfig({
            android_url: dl.android_url || '',
            ios_url: dl.ios_url || '',
            android_coming_soon: Boolean(dl.android_coming_soon ?? !dl.android_url),
            ios_coming_soon: Boolean(dl.ios_coming_soon ?? !dl.ios_url),
          });
        }
      })
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const handleOpenStore = (platform: 'android' | 'ios') => {
    const url = platform === 'android' ? config.android_url : config.ios_url;
    const isComingSoon = platform === 'android' ? config.android_coming_soon : config.ios_coming_soon;
    if (!url || isComingSoon) {
      setComingSoonPlatform(platform);
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-[#FBF6EE] border-2 border-[#DECBB3] shadow-2xl overflow-hidden text-[#3B2618]"
      >
        <div className="px-6 py-5 bg-gradient-to-r from-[#3B2618] to-[#5A3A22] text-[#FBF6EE] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#F7C93E] text-[#3B2618] flex items-center justify-center shadow-sm">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold">{t('app.modal_title')}</h3>
              <p className="text-[11px] text-[#F3DFBA] font-medium">ASTROTIME GLOBAL</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-1.5 rounded-full hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-sm text-[#5A3E2B] leading-relaxed">{t('app.modal_subtitle')}</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleOpenStore('android')}
              className="flex items-center justify-between px-4 py-3.5 rounded-2xl bg-[#3B2618] hover:bg-[#4A301F] text-[#FBF6EE] border border-[#2A1B10] shadow-sm transition-all cursor-pointer group"
            >
              <div className="text-left">
                <div className="text-[10px] uppercase tracking-wider text-[#F7C93E] font-bold">Android</div>
                <div className="text-xs font-extrabold">{t('app.android_btn')}</div>
              </div>
              <ExternalLink className="w-4 h-4 text-[#F7C93E] shrink-0 group-hover:translate-x-0.5 transition-transform" />
            </button>

            <button
              type="button"
              onClick={() => handleOpenStore('ios')}
              className="flex items-center justify-between px-4 py-3.5 rounded-2xl bg-[#EFE3D3] hover:bg-[#E7D4BC] text-[#3B2618] border border-[#DECBB3] shadow-sm transition-all cursor-pointer group"
            >
              <div className="text-left">
                <div className="text-[10px] uppercase tracking-wider text-[#9A5B25] font-bold">iOS / iPhone</div>
                <div className="text-xs font-extrabold">{t('app.ios_btn')}</div>
              </div>
              <ExternalLink className="w-4 h-4 text-[#9A5B25] shrink-0 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>

          {comingSoonPlatform && (
            <div className="p-4 rounded-2xl bg-[#FEF3C7] border border-[#F59E0B]/40 flex items-start gap-3">
              <Clock className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-extrabold text-[#92400E] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  {comingSoonPlatform === 'android' ? 'Google Play — ' : 'Apple App Store — '}
                  {t('app.coming_soon')}
                </p>
                <p className="text-xs text-[#78350F] mt-1">{t('app.coming_soon_desc')}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
