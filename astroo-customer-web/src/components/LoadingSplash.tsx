'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

export default function LoadingSplash() {
  const pathname = usePathname();
  const [phase, setPhase] = useState<'visible' | 'fading' | 'hidden'>('visible');

  const isPortalRoute =
    pathname === '/admin' ||
    pathname?.startsWith('/admin/') ||
    pathname === '/astrologer' ||
    pathname?.startsWith('/astrologer/');

  useEffect(() => {
    if (isPortalRoute) return;
    // Safety auto-dismiss in case autoplay or onEnded is delayed by browser
    const fadeTimer = setTimeout(() => setPhase('fading'), 6200);
    const hideTimer = setTimeout(() => setPhase('hidden'), 6800);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, [isPortalRoute]);

  const handleVideoEnded = () => {
    setPhase('fading');
    setTimeout(() => setPhase('hidden'), 500);
  };

  if (isPortalRoute || phase === 'hidden') return null;

  return (
    <div
      aria-label="Loading AstroTime"
      className={`fixed inset-0 z-[100] flex items-center justify-center overflow-hidden transition-opacity duration-500 select-none ${
        phase === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        backgroundColor: '#EED6AE',
        backgroundImage: [
          // Center warm luminous aura matching video core (#FFF5D8 -> #FEF1C8)
          'radial-gradient(ellipse 70% 42% at 50% 49%, rgba(255,246,214,0.98) 0%, rgba(253,239,200,0.88) 44%, rgba(243,217,168,0.35) 75%, rgba(235,204,154,0) 100%)',
          // Horizontal creamish-gold vignette matching video side corners (#E8CE9F .. #FAF0D7)
          'linear-gradient(to right, #E8CE9E 0%, #F3DFBA 24%, #FCF0D4 50%, #F3DFBA 76%, #E8CE9E 100%)',
        ].join(', '),
      }}
    >
      {/* Responsive Animated Krishna & AstroTime Video */}
      <video
        src="/videos/astrotime_loading.mp4"
        autoPlay
        muted
        playsInline
        preload="auto"
        onEnded={handleVideoEnded}
        onError={handleVideoEnded}
        className="splash-video-responsive"
      />

      {/* Enter Button at Top-Right */}
      <button
        type="button"
        onClick={() => setPhase('hidden')}
        className="absolute top-4 right-4 z-30 px-4 py-2 rounded-full bg-[#F7C93E] hover:bg-[#FACC15] text-[#3B2618] border-2 border-[#EAB308] text-xs sm:text-sm font-extrabold shadow-md active:scale-95 transition-all cursor-pointer"
      >
        Enter ➔
      </button>
    </div>
  );
}
