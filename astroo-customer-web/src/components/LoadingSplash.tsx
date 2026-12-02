'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

export default function LoadingSplash() {
  const pathname = usePathname();
  const [phase, setPhase] = useState<'visible' | 'fading' | 'hidden'>('visible');

  const isPortalRoute = pathname?.startsWith('/admin') || pathname?.startsWith('/astrologer');

  useEffect(() => {
    const fadeTimer = setTimeout(() => setPhase('fading'), 3300);
    const hideTimer = setTimeout(() => setPhase('hidden'), 3900);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, []);

  if (isPortalRoute || phase === 'hidden') return null;

  return (
    <div
      aria-label="Loading AstroTime"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden px-4 transition-opacity duration-600 select-none ${
        phase === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        background:
          'radial-gradient(circle at 50% 42%, #FBF6EE 0%, #F1E3CE 48%, #DEC6A8 100%)',
      }}
    >
      {/* Subtle Top-Left Mandala Corner Watermark */}
      <svg
        viewBox="0 0 200 200"
        className="pointer-events-none absolute -top-12 -left-12 w-56 h-56 opacity-20 text-[#9A5B25]"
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

      {/* Skip Button */}
      <button
        type="button"
        onClick={() => setPhase('hidden')}
        className="absolute top-4 right-4 z-20 px-3.5 py-1.5 rounded-full bg-[#F7C93E] hover:bg-[#FACC15] text-[#3B2618] border border-[#EAB308] text-xs font-bold shadow-xs transition-all cursor-pointer"
      >
        Enter ➔
      </button>

      {/* Center Divine Stage */}
      <div className="relative w-full max-w-[440px] flex flex-col items-center">
        {/* Rotating Sacred Zodiac / Mandala Ring Behind Krishna */}
        <div className="pointer-events-none absolute top-[110px] w-[320px] h-[320px] sm:w-[360px] sm:h-[360px] flex items-center justify-center opacity-35">
          <svg
            viewBox="0 0 300 300"
            className="w-full h-full text-[#854D1E] animate-mandala-slow"
            fill="none"
            stroke="currentColor"
          >
            <circle cx="150" cy="150" r="142" strokeWidth="1.2" strokeDasharray="5 4" />
            <circle cx="150" cy="150" r="122" strokeWidth="1.5" />
            <circle cx="150" cy="150" r="98" strokeWidth="1" strokeDasharray="2 5" />
            {Array.from({ length: 12 }).map((_, i) => (
              <line
                key={i}
                x1="150"
                y1="8"
                x2="150"
                y2="28"
                strokeWidth="1.2"
                transform={`rotate(${i * 30} 150 150)`}
              />
            ))}
          </svg>
        </div>

        {/* Soft Golden Halo */}
        <div
          className="pointer-events-none absolute top-[105px] w-72 h-72 rounded-full blur-3xl opacity-70"
          style={{
            background:
              'radial-gradient(circle, rgba(247,201,62,0.55) 0%, rgba(217,119,6,0.18) 55%, transparent 75%)',
          }}
        />

        {/* 1. Animated Peacock Feather + Left-to-Right "ASTRO TIME" Reveal */}
        <div className="relative z-20 w-[330px] sm:w-[400px] -mb-20 sm:-mb-24 animate-feather-sway">
          <svg viewBox="0 0 640 230" className="w-full h-auto drop-shadow-[0_10px_18px_rgba(59,38,24,0.22)]">
            <defs>
              {/* Feather Color Gradients */}
              <linearGradient id="featherEmerald" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#14532D" />
                <stop offset="35%" stopColor="#0F766E" />
                <stop offset="68%" stopColor="#15803D" />
                <stop offset="100%" stopColor="#CA8A04" />
              </linearGradient>
              <linearGradient id="featherTeal" x1="0%" y1="50%" x2="100%" y2="50%">
                <stop offset="0%" stopColor="#0D9488" />
                <stop offset="50%" stopColor="#0284C7" />
                <stop offset="100%" stopColor="#16A34A" />
              </linearGradient>
              <linearGradient id="featherGoldQuill" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#FEF08A" />
                <stop offset="50%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#78350F" />
              </linearGradient>
              <linearGradient id="astroTimeTextGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#FEF08A" />
                <stop offset="35%" stopColor="#FDE047" />
                <stop offset="65%" stopColor="#FFFFFF" />
                <stop offset="100%" stopColor="#F7C93E" />
              </linearGradient>
              <radialGradient id="peacockEyeGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#0F172A" />
                <stop offset="38%" stopColor="#1D4ED8" />
                <stop offset="65%" stopColor="#0D9488" />
                <stop offset="86%" stopColor="#CA8A04" />
                <stop offset="100%" stopColor="#166534" stopOpacity="0" />
              </radialGradient>
              <path
                id="astrotime-feather-arc"
                d="M 88,162 Q 305,46 538,144"
              />
            </defs>

            {/* Lush Arched Peacock Feather Silhouette */}
            <path
              d="M 48,188 C 120,76 285,12 485,68 C 556,88 598,128 614,162 C 560,152 505,176 440,158 C 330,126 210,136 92,198 Z"
              fill="url(#featherEmerald)"
              opacity="0.96"
            />
            <path
              d="M 78,176 C 155,82 300,34 495,86 C 545,100 580,128 594,152 C 540,140 480,155 415,138 C 315,112 205,125 108,184 Z"
              fill="url(#featherTeal)"
              opacity="0.72"
            />

            {/* Fine Golden & Teal Feather Barbs */}
            {Array.from({ length: 28 }).map((_, idx) => {
              const t = idx / 27;
              const x = Number((68 + t * 490).toFixed(2));
              const y = Number((175 - Math.sin(t * Math.PI) * 95).toFixed(2));
              const cx = (x + 18).toFixed(2);
              const cy = (y - 34).toFixed(2);
              const ex = (x + 42).toFixed(2);
              const ey = (y - 26).toFixed(2);
              return (
                <path
                  key={idx}
                  d={`M ${x.toFixed(2)},${y.toFixed(2)} Q ${cx},${cy} ${ex},${ey}`}
                  fill="none"
                  stroke={idx % 3 === 0 ? '#FDE047' : '#5EEAD4'}
                  strokeWidth={idx % 2 === 0 ? '1.6' : '1.1'}
                  strokeOpacity="0.65"
                  strokeLinecap="round"
                />
              );
            })}

            {/* Central Feather Shaft (Quill) */}
            <path
              d="M 44,192 Q 310,64 566,144"
              fill="none"
              stroke="url(#featherGoldQuill)"
              strokeWidth="4"
              strokeLinecap="round"
              opacity="0.9"
            />

            {/* Iridescent Peacock Eye (Mayurpankh) on Right */}
            <g transform="translate(525, 132) rotate(14)">
              <ellipse cx="0" cy="0" rx="46" ry="30" fill="url(#peacockEyeGlow)" />
              <ellipse cx="-2" cy="0" rx="22" ry="15" fill="#1E3A8A" />
              <ellipse cx="-4" cy="0" rx="11" ry="8" fill="#090D16" />
              <circle cx="-7" cy="-3" r="2.6" fill="#FEF08A" opacity="0.85" />
            </g>
          </svg>

          {/* Left-to-Right Animated "ASTRO TIME" Overlay Directly on Top of Peacock Feather */}
          <div className="pointer-events-none absolute inset-0 animate-astrotime-ltr overflow-hidden">
            <svg viewBox="0 0 640 230" className="w-full h-auto">
              <defs>
                <path
                  id="astrotime-feather-arc-text"
                  d="M 88,162 Q 305,46 538,144"
                />
                <linearGradient id="astroTimeOverlayGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#FEF9C3" />
                  <stop offset="30%" stopColor="#FDE047" />
                  <stop offset="65%" stopColor="#F59E0B" />
                  <stop offset="100%" stopColor="#FEF08A" />
                </linearGradient>
              </defs>
              {/* Dark shadow stroke for crisp readability against feather */}
              <text
                fontSize="52"
                fontWeight="900"
                letterSpacing="5"
                fontFamily="Georgia, 'Times New Roman', serif"
                fill="#2B1B12"
                stroke="#2B1B12"
                strokeWidth="7"
                strokeLinejoin="round"
                opacity="0.85"
                dy="6"
              >
                <textPath href="#astrotime-feather-arc-text" startOffset="50%" textAnchor="middle">
                  ASTRO TIME
                </textPath>
              </text>
              {/* Illuminated Gold "ASTRO TIME" Text */}
              <text
                fontSize="52"
                fontWeight="900"
                letterSpacing="5"
                fontFamily="Georgia, 'Times New Roman', serif"
                fill="url(#astroTimeOverlayGrad)"
                stroke="#4A2C18"
                strokeWidth="1.5"
                dy="6"
              >
                <textPath href="#astrotime-feather-arc-text" startOffset="50%" textAnchor="middle">
                  ASTRO TIME
                </textPath>
              </text>
            </svg>
          </div>
        </div>

        {/* 2. Animated Lord Krishna Playing Flute */}
        <div className="relative z-10 w-[290px] sm:w-[340px] aspect-square flex items-center justify-center animate-krishna-float">
          <img
            src="/images/krishna_loading.jpg"
            alt="Lord Krishna playing flute"
            className="w-full h-full object-contain rounded-full"
            style={{
              WebkitMaskImage:
                'radial-gradient(ellipse 76% 74% at 50% 52%, #000 58%, transparent 98%)',
              maskImage:
                'radial-gradient(ellipse 76% 74% at 50% 52%, #000 58%, transparent 98%)',
              mixBlendMode: 'multiply',
            }}
          />

          {/* Floating Golden Flute Motes */}
          <span
            className="absolute left-[22%] top-[56%] w-2 h-2 rounded-full bg-[#F7C93E] shadow-[0_0_8px_#F7C93E]"
            style={{ animation: 'moteRise 2.4s ease-out infinite' }}
          />
          <span
            className="absolute left-[34%] top-[52%] w-1.5 h-1.5 rounded-full bg-[#FDE047] shadow-[0_0_8px_#FDE047]"
            style={{ animation: 'moteRise 2.8s ease-out 0.6s infinite' }}
          />
          <span
            className="absolute right-[26%] top-[48%] w-2 h-2 rounded-full bg-[#F7C93E] shadow-[0_0_8px_#F7C93E]"
            style={{ animation: 'moteRise 2.6s ease-out 1.1s infinite' }}
          />
        </div>

        {/* 3. Tagline & Progress Indicator */}
        <div className="relative z-20 -mt-4 text-center space-y-2">
          <p className="text-xs sm:text-sm font-bold tracking-[0.22em] text-[#3B2618] uppercase">
            BUILD YOUR FUTURE WITH
          </p>
          <h2 className="text-2xl sm:text-3xl font-serif font-extrabold tracking-[0.16em] text-[#78350F] drop-shadow-2xs">
            ASTRO TIME
          </h2>

          {/* Creamish Brown & Yellow Progress Track */}
          <div className="mx-auto mt-3 w-56 h-1.5 rounded-full bg-[#DECBB3] overflow-hidden border border-[#C8B094]">
            <div className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] via-[#F7C93E] to-[#FDE047] animate-progress-fill" />
          </div>
        </div>
      </div>
    </div>
  );
}
