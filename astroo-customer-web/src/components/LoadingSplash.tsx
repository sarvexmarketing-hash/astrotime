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
      className={`fixed inset-0 z-[100] flex items-center justify-center overflow-hidden transition-opacity duration-500 select-none ${
        phase === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        background:
          'radial-gradient(circle at 50% 48%, #FBF4E4 0%, #F6E9CE 52%, #EEDAB6 100%)',
      }}
    >
      {/* Mobile subtle mandala ambiance behind feathered video */}
      <svg
        viewBox="0 0 200 200"
        className="pointer-events-none absolute -top-12 -left-12 w-56 h-56 opacity-20 text-[#9A5B25] md:hidden"
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
      >
        <circle cx="100" cy="100" r="88" strokeDasharray="4 4" />
        <circle cx="100" cy="100" r="68" />
        <circle cx="100" cy="100" r="46" strokeDasharray="3 3" />
        {Array.from({ length: 12 }).map((_, i) => (
          <ellipse
            key={i}
            cx="100"
            cy="52"
            rx="12"
            ry="32"
            transform={`rotate(${i * 30} 100 100)`}
          />
        ))}
      </svg>

      {/* Responsive Animated Krishna & AstroTime Video:
          - Phone (< md): object-contain + feathered vertical mask so full "ASTRO TIME" & feather never crop horizontally
          - Desktop/Tablet (>= md): object-cover fills the whole wide screen seamlessly */}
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
