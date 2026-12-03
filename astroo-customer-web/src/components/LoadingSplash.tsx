'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

export default function LoadingSplash() {
  const pathname = usePathname();
  const [phase, setPhase] = useState<'visible' | 'fading' | 'hidden'>('visible');

  const isPortalRoute = pathname?.startsWith('/admin') || pathname?.startsWith('/astrologer');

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
      className={`fixed inset-0 z-[100] bg-[#F4E7CD] overflow-hidden transition-opacity duration-500 select-none ${
        phase === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Full-Screen Animated Krishna & AstroTime Video */}
      <video
        src="/videos/astrotime_loading.mp4"
        autoPlay
        muted
        playsInline
        preload="auto"
        onEnded={handleVideoEnded}
        onError={handleVideoEnded}
        className="absolute inset-0 w-full h-full object-cover"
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
