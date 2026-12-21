'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

const SESSION_SPLASH_KEY = 'astrotime_global_splash_seen_v1';

export default function LoadingSplash() {
  const pathname = usePathname();
  const [phase, setPhase] = useState<'visible' | 'fading' | 'hidden'>('visible');

  const isPortalRoute =
    pathname === '/admin' ||
    pathname?.startsWith('/admin/') ||
    pathname === '/astrologer' ||
    pathname?.startsWith('/astrologer/');

  useEffect(() => {
    if (isPortalRoute) {
      setPhase('hidden');
      return;
    }
    try {
      if (sessionStorage.getItem(SESSION_SPLASH_KEY) === '1') {
        setPhase('hidden');
        return;
      }
      sessionStorage.setItem(SESSION_SPLASH_KEY, '1');
    } catch {
      // ignore sessionStorage error
    }

    // Fast, smooth ~1.5s intro animation with clean fade and zero blank screen
    const fadeTimer = setTimeout(() => setPhase('fading'), 1350);
    const hideTimer = setTimeout(() => setPhase('hidden'), 1700);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, [isPortalRoute]);

  const dismissNow = () => {
    setPhase('fading');
    setTimeout(() => setPhase('hidden'), 220);
  };

  if (isPortalRoute || phase === 'hidden') return null;

  return (
    <div
      aria-label="Loading Astrotime Global"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden transition-opacity duration-300 ease-out will-change-[opacity] select-none px-4 ${
        phase === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        backgroundColor: '#EED6AE',
        backgroundImage: [
          'radial-gradient(ellipse 72% 48% at 50% 45%, rgba(255,246,214,0.98) 0%, rgba(253,239,200,0.9) 44%, rgba(243,217,168,0.4) 75%, rgba(235,204,154,0) 100%)',
          'linear-gradient(to right, #E8CE9E 0%, #F3DFBA 24%, #FCF0D4 50%, #F3DFBA 76%, #E8CE9E 100%)',
        ].join(', '),
      }}
    >
      {/* Centered Krishna Animation / Artwork + ASTROTIME GLOBAL Branding */}
      <div className="relative z-20 flex flex-col items-center justify-center text-center max-w-md w-full animate-[fadeIn_0.35s_ease-out]">
        <div className="relative w-56 h-56 sm:w-72 sm:h-72 rounded-full overflow-hidden shadow-[0_14px_44px_rgba(122,74,24,0.28)] border-2 border-[#F7C93E]/70 bg-[#FAF0D7]">
          <img
            src="/images/krishna_loading.jpg"
            alt="Astrotime Global Sacred Vedic Guidance"
            loading="eager"
            decoding="sync"
            onError={dismissNow}
            className="w-full h-full object-cover object-center scale-105 transition-transform duration-700"
          />
        </div>

        {/* Exact required branding directly underneath Krishna animation */}
        <div className="mt-5 sm:mt-6 flex flex-col items-center">
          <div className="w-24 h-0.5 bg-gradient-to-r from-transparent via-[#D49B27] to-transparent mb-2.5" />
          <h1
            className="text-2xl sm:text-3xl md:text-4xl font-black tracking-[0.22em] uppercase drop-shadow-[0_2px_10px_rgba(122,74,24,0.35)]"
            style={{
              backgroundImage: 'linear-gradient(180deg, #FFFFFF 0%, #FFF3C4 45%, #D99B26 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              WebkitTextStroke: '0.6px rgba(107, 63, 21, 0.45)',
            }}
          >
            ASTROTIME GLOBAL
          </h1>
          <p className="mt-1.5 text-[11px] sm:text-xs font-bold tracking-[0.28em] uppercase text-[#6B4423]/90">
            Vedic Wisdom &bull; Sacred Guidance
          </p>
          <div className="w-16 h-0.5 bg-gradient-to-r from-transparent via-[#D49B27] to-transparent mt-2.5" />
        </div>
      </div>

      {/* Skip / Enter Button */}
      <button
        type="button"
        onClick={dismissNow}
        className="absolute top-4 right-4 z-30 px-4 py-2 rounded-full bg-[#F7C93E] hover:bg-[#FACC15] text-[#3B2618] border-2 border-[#EAB308] text-xs sm:text-sm font-extrabold shadow-md active:scale-95 transition-all cursor-pointer"
      >
        Enter ➔
      </button>
    </div>
  );
}
