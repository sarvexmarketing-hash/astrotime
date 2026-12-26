"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Astrologer, Consultation } from "@/lib/types";
import { SEED_ASTROLOGERS, SEED_POOJA_AND_SHOP } from "@/lib/mock-store";
import { consultationsService } from "@/services/consultations";
import { useLanguage } from "@/context/LanguageContext";
import DownloadAppModal from "@/components/DownloadAppModal";
import { Search, MessageCircle, Phone, X, Sparkles, Loader2, Heart, Smartphone } from "lucide-react";

interface ZodiacSignItem {
  name: string;
  sanskrit: string;
  icon: string;
  dates: string;
}

interface MobileHomeViewProps {
  astrologers: Astrologer[];
  zodiacSigns: ZodiacSignItem[];
  selectedSign: string;
  onSelectSign: (sign: string) => void;
  horoscopePrediction: string;
  horoscopeLoading: boolean;
}

function DailyHoroscopeSvg() {
  return (
    <svg
      viewBox="0 0 36 36"
      className="w-7 h-7"
      fill="none"
      stroke="#3B2618"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {/* Rising Sun & Rays matching screenshot */}
      <path d="M5 24h26" />
      <path d="M9 28h18" />
      <path d="M11 24a7 7 0 0 1 14 0" />
      <path d="M18 8v4" />
      <path d="M10.5 11.5l2.5 2.5" />
      <path d="M25.5 11.5l-2.5 2.5" />
      <path d="M6.5 18H10" />
      <path d="M26 18h3.5" />
    </svg>
  );
}

function FreeKundliSvg() {
  return (
    <svg
      viewBox="0 0 36 36"
      className="w-7 h-7"
      fill="none"
      stroke="#3B2618"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {/* Vedic North Indian Kundli Chart */}
      <rect x="6" y="6" width="24" height="24" rx="2" />
      <path d="M6 6l24 24" />
      <path d="M30 6L6 30" />
      <path d="M18 6l12 12-12 12L6 18 18 6Z" />
    </svg>
  );
}

function MuhurthamSvg() {
  return (
    <svg
      viewBox="0 0 36 36"
      className="w-7 h-7"
      fill="none"
      stroke="#3B2618"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {/* Panchang Calendar + Auspicious Muhurtham Clock */}
      <rect x="6.5" y="9" width="23" height="20.5" rx="3" />
      <path d="M6.5 14.5h23" />
      <path d="M12 6.5v4.5" />
      <path d="M24 6.5v4.5" />
      <circle cx="18" cy="22" r="4.5" />
      <path d="M18 19.6V22l1.8 1.2" />
    </svg>
  );
}

export default function MobileHomeView({
  astrologers,
  zodiacSigns,
  selectedSign,
  onSelectSign,
  horoscopePrediction,
  horoscopeLoading,
}: MobileHomeViewProps) {
  const router = useRouter();
  const { t } = useLanguage();
  const [searchText, setSearchText] = useState("");
  const [sessions, setSessions] = useState<Consultation[]>([]);
  const [showHoroscopeSheet, setShowHoroscopeSheet] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);

  useEffect(() => {
    consultationsService
      .getHistory()
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) {
          setSessions(list);
        }
      })
      .catch(() => {});
  }, []);

  const displayAstrologers = (astrologers.length > 0 ? astrologers : SEED_ASTROLOGERS).filter(
    (a) => {
      if (!searchText.trim()) return true;
      const q = searchText.trim().toLowerCase();
      return (
        a.display_name?.toLowerCase().includes(q) ||
        a.specializations?.some((s) => s.toLowerCase().includes(q)) ||
        a.bio?.toLowerCase().includes(q)
      );
    }
  );

  // Fallback demo session if local storage hasn't been hydrated yet
  const primarySession: Consultation = sessions[0] || {
    id: "cons-sample-001",
    user_id: "demo-seeker-001",
    astrologer_id: SEED_ASTROLOGERS[0].id,
    astrologer_name: SEED_ASTROLOGERS[0].display_name,
    astrologer_avatar: SEED_ASTROLOGERS[0].avatar_url,
    type: "chat",
    state: "ENDED",
    rate_per_minute: SEED_ASTROLOGERS[0].per_minute_rate,
    total_amount: 125,
    created_at: new Date().toISOString(),
  };

  const sessionDateFormatted = (() => {
    try {
      return new Date(primarySession.created_at).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    } catch {
      return "03 Dec 2026";
    }
  })();

  const storeItems = [
    {
      label: "All Gemstones",
      href: "/shop?category=Gemstones",
      image:
        SEED_POOJA_AND_SHOP.find((i) => i.category === "Gemstones")?.image_url ||
        "/images/shop/yellow-sapphire-pukhraj.jpg",
    },
    {
      label: "Rudraksha",
      href: "/shop?category=Rudraksha",
      image:
        SEED_POOJA_AND_SHOP.find((i) => i.category === "Rudraksha")?.image_url ||
        "/images/shop/rudraksha-mala.jpg",
    },
    {
      label: "Crystals",
      href: "/shop?category=Crystals",
      image:
        SEED_POOJA_AND_SHOP.find((i) => i.category === "Crystals")?.image_url ||
        "/images/shop/raw-pyrite-crystal.jpg",
    },
    {
      label: "Sacred Yantras",
      href: "/shop?category=Yantras",
      image:
        SEED_POOJA_AND_SHOP.find((i) => i.category === "Yantras")?.image_url ||
        "/images/shop/maha-laxmi-yantra.jpg",
    },
    {
      label: "Pooja Remedies",
      href: "/pooja",
      image: "/images/pooja_remedy_card.jpg",
    },
  ];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchText.trim()) {
      router.push(`/astrologers?q=${encodeURIComponent(searchText.trim())}`);
    } else {
      router.push("/astrologers");
    }
  };

  return (
    <div className="md:hidden min-h-screen bg-[#F5ECE0] text-[#3B2618] pb-36">
      {/* 1. Search Bar */}
      <div className="bg-[#FBF6EE] px-4 pt-2 pb-3.5 border-b border-[#DECBB3]/80 rounded-b-2xl shadow-2xs">
        <form
          onSubmit={handleSearchSubmit}
          className="flex items-center bg-[#F5ECE0] border border-[#DECBB3] rounded-full px-4 h-11 shadow-inner"
        >
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search astrologers, kundli, gems..."
            className="flex-1 bg-transparent text-xs font-medium text-[#3B2618] placeholder:text-[#8D6E59] focus:outline-none"
          />
          <button
            type="submit"
            aria-label="Search"
            className="p-1 text-[#5A3E2B] hover:text-[#3B2618] cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>
        </form>
      </div>

      {/* 2. Quick Service Circles (Daily Horoscope, Free Kundli, Muhurtham — NO Gemstones, Free Chat, or Blogs) */}
      <section className="px-4 pt-4 pb-2">
        <div className="grid grid-cols-3 gap-3 max-w-[330px] mx-auto">
          <button
            type="button"
            onClick={() => setShowHoroscopeSheet(true)}
            className="flex flex-col items-center gap-1.5 group cursor-pointer"
          >
            <div className="w-14 h-14 rounded-full bg-[#F7C93E] border-2 border-[#EAB308] shadow-xs flex items-center justify-center group-active:scale-95 transition-transform">
              <DailyHoroscopeSvg />
            </div>
            <span className="text-xs font-semibold text-[#5A3E2B] text-center leading-tight">
              Daily
              <br />
              Horoscope
            </span>
          </button>

          <Link
            href="/kundli"
            className="flex flex-col items-center gap-1.5 group"
          >
            <div className="w-14 h-14 rounded-full bg-[#F7C93E] border-2 border-[#EAB308] shadow-xs flex items-center justify-center group-active:scale-95 transition-transform">
              <FreeKundliSvg />
            </div>
            <span className="text-xs font-semibold text-[#5A3E2B] text-center leading-tight">
              Free
              <br />
              Kundli
            </span>
          </Link>

          <Link
            href="/muhurat"
            className="flex flex-col items-center gap-1.5 group"
          >
            <div className="w-14 h-14 rounded-full bg-[#F7C93E] border-2 border-[#EAB308] shadow-xs flex items-center justify-center group-active:scale-95 transition-transform">
              <MuhurthamSvg />
            </div>
            <span className="text-xs font-semibold text-[#5A3E2B] text-center leading-tight">
              {t("nav.muhurtham")}
            </span>
          </Link>
        </div>

        {/* Prominent Mobile Feature Strip: Horoscope Matching & Download App */}
        <div className="mt-3.5 grid grid-cols-2 gap-2.5">
          <Link
            href="/horoscope-matching"
            className="p-3 rounded-2xl bg-gradient-to-br from-[#FBF6EE] to-[#FEF08A]/70 border border-[#EAB308] shadow-2xs flex items-center gap-2.5"
          >
            <div className="w-9 h-9 rounded-full bg-[#F7C93E] flex items-center justify-center shrink-0">
              <Heart className="w-4 h-4 text-[#9A5B25] fill-[#9A5B25]" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold text-[#3B2618] leading-tight truncate">
                {t("hero.cta_match")}
              </div>
              <div className="text-[10px] text-[#7A5E4B] font-semibold">36 Gunas Match</div>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setDownloadOpen(true)}
            className="p-3 rounded-2xl bg-[#3B2618] text-[#FBF6EE] border border-[#2A1B10] shadow-2xs flex items-center gap-2.5 text-left cursor-pointer"
          >
            <div className="w-9 h-9 rounded-full bg-[#F7C93E] text-[#3B2618] flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold text-[#F7C93E] leading-tight truncate">
                {t("hero.cta_download")}
              </div>
              <div className="text-[10px] text-[#F3DFBA] font-semibold">Android &amp; iOS</div>
            </div>
          </button>
        </div>
      </section>
      <DownloadAppModal open={downloadOpen} onClose={() => setDownloadOpen(false)} />

      {/* 3. My Sessions (Directly beneath quick icons — NO ads in between) */}
      <section className="px-4 pt-3 pb-2 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold text-[#3B2618]">
            My Sessions
          </h2>
          <Link
            href="/history"
            className="text-xs font-bold text-[#7A5E4B] hover:text-[#3B2618]"
          >
            View All
          </Link>
        </div>

        <div className="rounded-2xl bg-[#FBF6EE] border border-[#DECBB3] p-3.5 shadow-xs flex items-center gap-3.5">
          <div className="relative shrink-0">
            <div className="w-16 h-16 rounded-full p-0.5 border-2 border-[#DECBB3] bg-[#EFE3D3] overflow-hidden">
              <img
                src={
                  primarySession.astrologer_avatar ||
                  "/images/pandit_astrotime_1.jpg"
                }
                alt={primarySession.astrologer_name || "Astrologer"}
                className="w-full h-full object-cover rounded-full"
              />
            </div>
            <span className="absolute bottom-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-[#22C55E] border-2 border-[#FBF6EE]" />
          </div>

          <div className="flex-1 min-w-0 space-y-2">
            <div>
              <h3 className="text-base font-extrabold text-[#3B2618] truncate">
                {primarySession.astrologer_name || "Pt. Javed Sayed"}
              </h3>
              <p className="text-xs font-medium text-[#7A5E4B]">
                {sessionDateFormatted}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href={
                  primarySession.type === "call"
                    ? `/call/${primarySession.id}`
                    : `/chat/${primarySession.id}`
                }
                className="flex-1 py-2 px-2.5 rounded-xl bg-[#F5ECE0] hover:bg-[#EFE3D3] border border-[#DECBB3] text-[#3B2618] text-xs font-bold text-center transition-colors"
              >
                {primarySession.type === "call" ? "View Call" : "View Chat"}
              </Link>
              <Link
                href={`/astrologers/${primarySession.astrologer_id}`}
                className="flex-1 py-2 px-2.5 rounded-xl bg-[#F7C93E] hover:bg-[#FACC15] border border-[#EAB308] text-[#3B2618] text-xs font-extrabold text-center shadow-2xs transition-colors"
              >
                {primarySession.type === "call" ? "Call Again" : "Chat Again"}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Astrologers Carousel (Directly beneath My Sessions) */}
      <section className="pt-3 pb-3 space-y-2.5">
        <div className="px-4 flex items-center justify-between">
          <h2 className="text-base font-extrabold text-[#3B2618]">
            Astrologers
          </h2>
          <Link
            href="/astrologers"
            className="text-xs font-bold text-[#7A5E4B] hover:text-[#3B2618]"
          >
            View All
          </Link>
        </div>

        <div className="flex gap-3 overflow-x-auto px-4 pb-1 no-scrollbar">
          {displayAstrologers.slice(0, 8).map((astro, idx) => {
            const avatarSrc =
              astro.avatar_url ||
              `/images/pandit_astrotime_${(idx % 3) + 1}.jpg`;
            return (
              <div
                key={astro.id}
                className="w-[134px] shrink-0 rounded-2xl bg-[#FBF6EE] border border-[#DECBB3] p-3 flex flex-col items-center text-center shadow-xs"
              >
                <div className="relative">
                  <div className="w-[74px] h-[74px] rounded-full p-0.5 border-2 border-[#F7C93E] bg-[#EFE3D3] overflow-hidden">
                    <img
                      src={avatarSrc}
                      alt={astro.display_name}
                      className="w-full h-full object-cover rounded-full"
                    />
                  </div>
                  {astro.is_online && (
                    <span className="absolute bottom-0.5 right-0.5 w-3 h-3 rounded-full bg-[#22C55E] border-2 border-[#FBF6EE]" />
                  )}
                </div>

                <h3 className="mt-2 text-sm font-extrabold text-[#3B2618] truncate w-full">
                  {astro.display_name}
                </h3>
                <p className="text-xs font-medium text-[#7A5E4B] mt-0.5">
                  ₹ {astro.per_minute_rate}/min
                </p>

                <Link
                  href={`/astrologers/${astro.id}`}
                  className="mt-2.5 w-full py-1.5 rounded-full border border-[#9A5B25] text-[#7A3E11] bg-[#F5ECE0]/70 hover:bg-[#EFE3D3] text-xs font-bold transition-colors"
                >
                  Chat
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. AstroTime Store (Directly beneath Astrologers — NO Blogs section) */}
      <section className="mt-2 bg-[#EFE3D3]/85 border-y border-[#DECBB3] py-4 space-y-3">
        <div className="px-4 flex items-center justify-between">
          <h2 className="text-base font-extrabold text-[#3B2618]">
            AstroTime Store
          </h2>
          <Link
            href="/shop"
            className="text-xs font-bold text-[#9A5B25] underline underline-offset-2"
          >
            Visit Store
          </Link>
        </div>

        <div className="flex gap-3 overflow-x-auto px-4 pb-1 no-scrollbar">
          {storeItems.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="w-[84px] shrink-0 flex flex-col items-center text-center gap-1.5 group"
            >
              <div className="w-[82px] h-[82px] rounded-2xl bg-[#FBF6EE] border border-[#DECBB3] shadow-2xs overflow-hidden p-1 group-active:scale-95 transition-transform">
                <img
                  src={item.image}
                  alt={item.label}
                  loading="lazy"
                  onError={(e) => {
                    const target = e.currentTarget;
                    target.onerror = null;
                    target.src = "/images/shop/store-fallback.svg";
                  }}
                  className="w-full h-full object-cover rounded-xl"
                />
              </div>
              <span className="text-[11px] font-semibold text-[#3B2618] leading-tight">
                {item.label}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* 5b. Trust Highlights (Private & Confidential, Verified Astrologers, Secure Payments) */}
      <section className="px-4 py-6">
        <div className="grid grid-cols-3 gap-3 text-center">
          {/* Private & Confidential */}
          <div className="flex flex-col items-center gap-2.5">
            <div className="w-16 h-16 rounded-full bg-[#FBF6EE] border border-[#DECBB3] shadow-2xs flex items-center justify-center">
              <svg
                viewBox="0 0 36 36"
                className="w-8 h-8"
                fill="none"
                stroke="#3B2618"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M9.5 11.5a11 11 0 0 1 18.5 3.5" />
                <path d="M26.5 24.5A11 11 0 0 1 8 21" />
                <circle cx="8.5" cy="14" r="1.3" fill="#3B2618" />
                <circle cx="27.5" cy="22" r="1.3" fill="#3B2618" />
                <rect x="13" y="16.5" width="10" height="8" rx="1.8" />
                <path d="M15 16.5v-2a3 3 0 0 1 6 0v2" />
                <circle cx="18" cy="20.5" r="0.9" fill="#3B2618" />
              </svg>
            </div>
            <span className="text-xs font-bold text-[#3B2618] leading-snug">
              Private &amp;
              <br />
              Confidential
            </span>
          </div>

          {/* Verified Astrologers */}
          <div className="flex flex-col items-center gap-2.5">
            <div className="w-16 h-16 rounded-full bg-[#FBF6EE] border border-[#DECBB3] shadow-2xs flex items-center justify-center">
              <svg
                viewBox="0 0 36 36"
                className="w-8 h-8"
                fill="none"
                stroke="#3B2618"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="8" y="9" width="14" height="17" rx="2" />
                <circle cx="15" cy="14.5" r="2.2" />
                <path d="M11.5 20.5c.8-1.6 2-2.2 3.5-2.2s2.7.6 3.5 2.2" />
                <path d="M11.5 23h6" />
                <circle cx="24" cy="22.5" r="5" fill="#FBF6EE" />
                <path d="M21.8 22.5l1.5 1.5 2.9-3" />
              </svg>
            </div>
            <span className="text-xs font-bold text-[#3B2618] leading-snug">
              Verified
              <br />
              Astrologers
            </span>
          </div>

          {/* Secure Payments */}
          <div className="flex flex-col items-center gap-2.5">
            <div className="w-16 h-16 rounded-full bg-[#FBF6EE] border border-[#DECBB3] shadow-2xs flex items-center justify-center">
              <svg
                viewBox="0 0 36 36"
                className="w-8 h-8"
                fill="none"
                stroke="#3B2618"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M19.5 8.5 24 10.2v3.6c0 2.5-1.8 4.4-4.5 5.4-2.7-1-4.5-2.9-4.5-5.4v-3.6l4.5-1.7Z" />
                <path d="M19.5 12v4" />
                <path d="M20.8 12.8c-.4-.3-2.1-.4-2.3.5-.2.8 2.4.7 2.2 1.6-.2.9-1.9.8-2.4.5" />
                <path d="M8.5 21.5h3v5h-3z" />
                <path d="M11.5 22.5h4.5c1.5 0 2.5.8 3.5 1.5h4c1.2 0 2 .8 2 1.8l-7 1.7-4.5-1h-2.5" />
              </svg>
            </div>
            <span className="text-xs font-bold text-[#3B2618] leading-snug">
              Secure
              <br />
              Payments
            </span>
          </div>
        </div>
      </section>

      {/* 6. Floating Dual CTA Pills ("Chat with Astrologer" & "Call with Astrologer") */}
      <div className="fixed bottom-[70px] left-0 right-0 z-30 px-3 pointer-events-none md:hidden">
        <div className="max-w-md mx-auto flex items-center gap-2.5">
          <Link
            href="/astrologers?channel=chat"
            className="flex-1 pointer-events-auto h-11 rounded-full bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 border border-emerald-700 shadow-md flex items-center justify-center gap-1.5 text-[12px] font-extrabold text-white active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 transition-all"
          >
            <MessageCircle className="w-4 h-4 fill-white text-white" />
            <span>Chat with Astrologer</span>
          </Link>

          <Link
            href="/astrologers?channel=call"
            className="flex-1 pointer-events-auto h-11 rounded-full bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 border border-emerald-700 shadow-md flex items-center justify-center gap-1.5 text-[12px] font-extrabold text-white active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 transition-all"
          >
            <Phone className="w-4 h-4 fill-white text-white" />
            <span>Call with Astrologer</span>
          </Link>
        </div>
      </div>

      {/* Interactive Daily Horoscope Sheet when tapping Daily Horoscope logo */}
      {showHoroscopeSheet && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#FBF6EE] border-t-2 border-[#DECBB3] rounded-t-3xl p-5 space-y-4 max-h-[82vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#9A5B25]" />
                <h3 className="text-base font-extrabold text-[#3B2618]">
                  Daily Horoscope (Rashifal)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowHoroscopeSheet(false)}
                className="p-1.5 rounded-full bg-[#EFE3D3] text-[#3B2618]"
                aria-label="Close Daily Horoscope"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {zodiacSigns.map((z) => {
                const active = selectedSign === z.name;
                return (
                  <button
                    key={z.name}
                    type="button"
                    onClick={() => onSelectSign(z.name)}
                    className={`p-2 rounded-xl border text-center transition-colors ${
                      active
                        ? "bg-[#F7C93E] border-[#EAB308] text-[#3B2618] font-extrabold shadow-2xs"
                        : "bg-[#F5ECE0] border-[#DECBB3] text-[#5A3E2B] font-semibold"
                    }`}
                  >
                    <div className="text-lg leading-none">{z.icon}</div>
                    <div className="text-[11px] mt-1">{z.name}</div>
                  </button>
                );
              })}
            </div>

            <div className="rounded-2xl bg-[#EFE3D3] border border-[#DECBB3] p-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-[#9A5B25] uppercase tracking-wider">
                  {selectedSign} • Today&apos;s Cosmic Forecast
                </span>
                {horoscopeLoading && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#9A5B25]" />
                )}
              </div>
              <p className="text-xs text-[#3B2618] leading-relaxed font-medium">
                {horoscopePrediction}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
