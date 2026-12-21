"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Astrologer } from "@/lib/types";
import { astrologersService } from "@/services/astrologers";
import { astrologyService } from "@/services/astrology";
import MobileHomeView from "@/components/MobileHomeView";
import DownloadAppModal from "@/components/DownloadAppModal";
import { useLanguage } from "@/context/LanguageContext";
import {
  CheckCircle,
  Star,
  ChevronRight,
  ChevronDown,
  X,
  Phone,
  MessageSquare,
  Sparkles,
  ShieldCheck,
  Calendar,
  ShoppingBag,
  ArrowRight,
  Smartphone,
  Heart,
} from "lucide-react";

// ============================================================================
// DATA & CONSTANTS MATCHING HomeScreen.kt
// ============================================================================
const HERO_ASTROLOGERS = [
  {
    name: "Vedic Jyotish",
    title: "Live Horoscope & Kundli",
    rating: "5.0",
    icon: "🕉️",
    image: "/images/pandit_astrotime_1.jpg",
  },
  {
    name: "Acharya Consultation",
    title: "Career & Marriage Guidance",
    rating: "5.0",
    icon: "☸️",
    image: "/images/pandit_astrotime_2.jpg",
  },
  {
    name: "Muhurat & Pooja",
    title: "Auspicious Timing & Rituals",
    rating: "5.0",
    icon: "🔮",
    image: "/images/pandit_astrotime_3.jpg",
  },
];

const ZODIAC_SIGNS = [
  { name: "Aries", sanskrit: "Mesh", icon: "♈", dates: "Mar 21 - Apr 19" },
  { name: "Taurus", sanskrit: "Vrishabh", icon: "♉", dates: "Apr 20 - May 20" },
  { name: "Gemini", sanskrit: "Mithun", icon: "♊", dates: "May 21 - Jun 20" },
  { name: "Cancer", sanskrit: "Kark", icon: "♋", dates: "Jun 21 - Jul 22" },
  { name: "Leo", sanskrit: "Simha", icon: "♌", dates: "Jul 23 - Aug 22" },
  { name: "Virgo", sanskrit: "Kanya", icon: "♍", dates: "Aug 23 - Sep 22" },
  { name: "Libra", sanskrit: "Tula", icon: "♎", dates: "Sep 23 - Oct 22" },
  { name: "Scorpio", sanskrit: "Vrishchik", icon: "♏", dates: "Oct 23 - Nov 21" },
  { name: "Sagittarius", sanskrit: "Dhanu", icon: "♐", dates: "Nov 22 - Dec 21" },
  { name: "Capricorn", sanskrit: "Makar", icon: "♑", dates: "Dec 22 - Jan 19" },
  { name: "Aquarius", sanskrit: "Kumbh", icon: "♒", dates: "Jan 20 - Feb 18" },
  { name: "Pisces", sanskrit: "Meen", icon: "♓", dates: "Feb 19 - Mar 20" },
];

const SAMPLE_BLOGS = [
  {
    title: "How Planet Saturn Influences Your Career in 2026",
    category: "Planetary Transits",
    author: "Acharya V. K. Shastri",
    date: "Oct 2026",
    preview: "Discover how Shani's celestial movement brings discipline, promotions, and auspicious breakthroughs.",
    content: "Saturn (Shani) represents karma, perseverance, and structure. In 2026, major planetary shifts reward honest effort, opening avenues for stable career progression, government promotions, and long-term financial foundations.",
  },
  {
    title: "The Sacred Power of Griha Pravesh & Shubh Muhurat",
    category: "Vedic Rituals",
    author: "Pandit Ram Naresh",
    date: "Oct 2026",
    preview: "Selecting the ideal planetary alignment to invite Goddess Lakshmi and harmony into your new abode.",
    content: "Entering a new home during an auspicious Choghadiya and Nakshatra ensures peace, prosperity, and warding off negative energies. Discover the prime Muhurat dates calculated with classical Vedic precision.",
  },
  {
    title: "Kundli Matching: Understanding the 36 Gunas in Marriage",
    category: "Vedic Astrology",
    author: "Dr. S. K. Shastri",
    date: "Oct 2026",
    preview: "A comprehensive guide to Ashta Kuta matching and spiritual compatibility between soulmates.",
    content: "In Vedic matrimony, Ashtakoota Milan evaluates mental harmony, longevity, emotional temperament, and progeny. Learn how specific doshas like Manglik can be balanced through authentic Vedic remedies.",
  },
];

const SAMPLE_TESTIMONIALS = [
  {
    name: "Priya Sharma",
    city: "Mumbai",
    review: "I was extremely anxious about my career transition. Pt. Jyotish Shastri accurately pinpointed my timeline and the guidance gave me immense peace of mind.",
  },
  {
    name: "Rahul Verma",
    city: "Delhi",
    review: "Connecting in under 10 seconds on chat is incredible! The kundli reading was remarkably precise and practical. 10/10 service.",
  },
  {
    name: "Ananya Iyer",
    city: "Bengaluru",
    review: "The Maha Mrityunjaya pooja was performed with pure devotion. The video consultation made my family feel right at the temple.",
  },
];

export default function HomePage() {
  const router = useRouter();
  const { t } = useLanguage();

  // Hero carousel state
  const [centerIndex, setCenterIndex] = useState(1);
  const [downloadOpen, setDownloadOpen] = useState(false);

  // Astrologers state
  const [astrologers, setAstrologers] = useState<Astrologer[]>([]);
  const [selectedCategory, setSelectedCategory] = useState("All");

  // Horoscope state
  const [selectedSign, setSelectedSign] = useState("Aries");
  const [horoscopePrediction, setHoroscopePrediction] = useState<string>(
    "Auspicious cosmic energies surround you today. New opportunities in your professional realm bring positive financial returns."
  );
  const [horoscopeLoading, setHoroscopeLoading] = useState(false);

  // Dialogs state (HomeScreen.kt line 290-346)
  const [corporateTitle, setCorporateTitle] = useState<string | null>(null);
  const [corporateContent, setCorporateContent] = useState("");
  const [showReviewsDialog, setShowReviewsDialog] = useState(false);
  const [selectedBlog, setSelectedBlog] = useState<(typeof SAMPLE_BLOGS)[0] | null>(null);
  const [showAllBlogsDialog, setShowAllBlogsDialog] = useState(false);

  // FAQ Accordion state
  const [expandedFaq, setExpandedFaq] = useState<number | null>(null);

  // Auto-rotate hero images every 2.6s (HomeScreen.kt line 668-673)
  useEffect(() => {
    const timer = setInterval(() => {
      setCenterIndex((prev) => (prev + 1) % 3);
    }, 2600);
    return () => clearInterval(timer);
  }, []);

  // Fetch astrologers from backend
  useEffect(() => {
    astrologersService
      .list({ limit: 12 })
      .then((data) => {
        if (data && data.length > 0) setAstrologers(data);
      })
      .catch(() => {});
  }, []);

  // Fetch daily horoscope
  useEffect(() => {
    setHoroscopeLoading(true);
    astrologyService
      .getDailyHoroscope(selectedSign.toLowerCase())
      .then((data) => {
        if (data?.prediction) setHoroscopePrediction(data.prediction);
      })
      .catch(() => {})
      .finally(() => setHoroscopeLoading(false));
  }, [selectedSign]);

  const handleCorporateClick = (title: string) => {
    const texts: Record<string, string> = {
      "Refund & Cancellation Policy":
        "We are dedicated to providing the highest quality astrological consultations and sacred pooja services.\n\n1. Consultation Guarantee: If you experience technical dropouts within 60 seconds, wallet funds are automatically restored.\n2. Pooja Bookings: Cancel or reschedule up to 24 hours prior for a 100% refund.\n3. E-commerce Products: Authentic gemstones and yantras can be returned within 7 days if damaged in transit.",
      "Terms & Conditions":
        "Welcome to AstroTime. By using our consultation features, pooja bookings, and spiritual store, you agree to these Terms.\n\n1. User Account: Users must maintain account confidentiality.\n2. Predictions: Astrology readings are faith and tradition-based advisory services.\n3. Wallet Balances: Wallet recharges are non-transferable.",
      "Privacy Policy":
        "AstroTime — Privacy Policy (Google Play Developer Policy & Data Safety Compliant)\nEffective Date: November 21, 2026 | AstroTime Spiritual Technologies Pvt. Ltd.\n\n1. Applications Covered:\n• AstroTime — Talk to Astrologers (Application ID: Astro.time_1)\n• AstroTime Astrologer Partner App (Application ID: com.astro.astrologer)\n• Web Portals (Customer, Astrologer & Admin)\n\n2. Information Collected:\n• Account phone number and optional profile details.\n• Astrological profile data (birth date, time, location) collected exclusively to compute Vedic Kundli charts and ephemeris.\n• In-app chat and consultation records.\n\n3. Data Retention & Account Deletion:\n• Users may manage or clear their local data anytime via Profile > Delete Account or by emailing privacy@astrotime.app.",
      "Disclaimer":
        "Astrology, Tarot, Numerology, Palmistry, and Vastu are ancient traditional sciences offering symbolic and psychological insights.\n\n1. Astrological advice does not substitute professional medical, legal, or financial counsel.\n2. Individual results may vary based on personal karma and effort.",
      "About Us":
        "AstroTime is India's leading online spiritual and astrological ecosystem.\n\n• Over 50,000 verified Astrologers, Vedic Pandits, and Tarot Masters.\n• Over 5 Crore happy seekers worldwide.\n• Mission: To bring authentic Vedic wisdom and peace to modern life.",
      "Pricing Policy":
        "Transparent & Honest Pricing:\n\n• First consultation is completely FREE for new seekers!\n• Astrologer rates start from ₹10/minute based on verified experience.\n• Transparent per-second billing with realtime wallet display.",
    };
    setCorporateTitle(title);
    setCorporateContent(texts[title] || "For corporate inquiries, reach out to our 24x7 support team.");
  };

  const categories = ["All", "Vedic", "Kundli", "Palmistry", "Love", "Career", "Marriage"];

  const filteredAstrologers = astrologers.filter((astro) => {
    if (selectedCategory === "All") return true;
    const str = `${astro.specializations?.join(" ") || ""} ${astro.bio || ""} ${astro.display_name || ""}`.toLowerCase();
    return str.includes(selectedCategory.toLowerCase());
  });

  return (
    <div className="min-h-screen bg-[#F5ECE0] text-[#3B2618] relative">
      {/* Mobile Phone App Layout (< 768px) */}
      <MobileHomeView
        astrologers={astrologers}
        zodiacSigns={ZODIAC_SIGNS}
        selectedSign={selectedSign}
        onSelectSign={setSelectedSign}
        horoscopePrediction={horoscopePrediction}
        horoscopeLoading={horoscopeLoading}
      />

      {/* Desktop / Tablet Layout (>= 768px) */}
      <div className="hidden md:block relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-28 space-y-6 sm:space-y-8">
        
        {/* ===================================================================== */}
        {/* 1. ASTROTIME EDITORIAL HERO BENTO                                     */}
        {/* ===================================================================== */}
        <section className="mt-4 rounded-[32px] bg-gradient-to-br from-[#FBF6EE] via-[#EFE1CE] to-[#E5CEB2] border-2 border-[#D4B898] p-6 sm:p-8 lg:p-10 shadow-md relative overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center relative z-10">
            {/* Left Column: Editorial Headline, Dual Yellow CTAs & Boxed Stats */}
            <div className="lg:col-span-6 flex flex-col items-start text-left space-y-5">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#3B2618] text-[#FBF6EE] shadow-xs select-none">
                <span className="w-2 h-2 rounded-full bg-[#F7C93E] animate-pulse" />
                <span className="text-xs font-bold tracking-wide">
                  {t("hero.badge")}
                </span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#3B2618] leading-[1.12] tracking-tight">
                {t("hero.title")}
              </h1>

              <p className="text-sm sm:text-base text-[#5A3E2B] max-w-xl leading-relaxed font-medium">
                {t("hero.subtitle")}
              </p>

              {/* Prominent CTAs: Chat at ₹1, Horoscope Matching, Download App, Free Kundli */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/astrologers?channel=chat"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-[#F7C93E] hover:bg-[#FACC15] text-[#3B2618] border border-[#EAB308] font-extrabold text-sm sm:text-base shadow-sm hover:shadow transition-all"
                >
                  <span>{t("hero.cta_chat")} ➔</span>
                </Link>
                <Link
                  href="/horoscope-matching"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-[#FEF08A] hover:bg-[#FDE047] text-[#3B2618] border border-[#EAB308] font-extrabold text-sm sm:text-base shadow-xs transition-all"
                >
                  <Heart className="w-4 h-4 text-[#9A5B25] fill-[#9A5B25]" />
                  <span>{t("hero.cta_match")}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setDownloadOpen(true)}
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-[#3B2618] hover:bg-[#5A3A22] text-[#F7C93E] border border-[#2A1B10] font-extrabold text-sm sm:text-base shadow-xs transition-all cursor-pointer"
                >
                  <Smartphone className="w-4 h-4 shrink-0" />
                  <span>{t("hero.cta_download")}</span>
                </button>
                <Link
                  href="/kundli"
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-[#FBF6EE] hover:bg-[#EFE3D3] text-[#3B2618] border border-[#DECBB3] font-bold text-sm shadow-xs transition-all"
                >
                  <span>{t("nav.kundli")}</span>
                </Link>
              </div>

              {/* Boxed Trust Metrics */}
              <div className="w-full pt-2 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { val: "100%", label: "Private & Secure" },
                  { val: "50+", label: "Vedic Pandits" },
                  { val: "12s", label: "Avg Connect Time" },
                  { val: "24×7", label: "Live Guidance" },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-2xl bg-[#FBF6EE]/90 border border-[#DECBB3] px-3.5 py-2.5 shadow-2xs"
                  >
                    <div className="text-base sm:text-lg font-extrabold text-[#3B2618]">{stat.val}</div>
                    <div className="text-[11px] text-[#7A5E4B] font-medium">{stat.label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Column: Large Spotlight + Cosmic Bento Cards */}
            <div className="lg:col-span-6 flex flex-col items-stretch space-y-3.5">
              {/* Large Spotlight Featured Astrologer Card */}
              <div
                onClick={() => setCenterIndex((prev) => (prev + 1) % 3)}
                className="relative aspect-[16/10] w-full rounded-3xl overflow-hidden border-2 border-[#EAB308] shadow-lg cursor-pointer group bg-[#EFE3D3]"
              >
                <img
                  src={HERO_ASTROLOGERS[centerIndex].image}
                  alt={HERO_ASTROLOGERS[centerIndex].name}
                  className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#2B1B12] via-[#2B1B12]/25 to-transparent" />

                <div className="absolute top-3.5 left-3.5 flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full bg-[#F7C93E] text-[#3B2618] text-[11px] font-extrabold shadow-xs">
                    ⭐ {HERO_ASTROLOGERS[centerIndex].rating} • Featured
                  </span>
                </div>

                <div className="absolute top-3.5 right-3.5 flex gap-1.5">
                  {HERO_ASTROLOGERS.map((h, i) => (
                    <span
                      key={h.name}
                      className={`h-2 rounded-full transition-all ${
                        i === centerIndex ? "w-5 bg-[#F7C93E]" : "w-2 bg-[#FBF6EE]/60"
                      }`}
                    />
                  ))}
                </div>

                <div className="absolute inset-x-0 bottom-0 p-4 flex items-end justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-extrabold text-[#FBF6EE] leading-tight">
                      {HERO_ASTROLOGERS[centerIndex].name}
                    </h3>
                    <p className="text-xs text-[#FEF08A] font-medium mt-0.5">
                      {HERO_ASTROLOGERS[centerIndex].title}
                    </p>
                  </div>
                  <Link
                    href="/astrologers?channel=chat"
                    onClick={(e) => e.stopPropagation()}
                    className="px-4 py-2 rounded-xl bg-[#F7C93E] hover:bg-[#FACC15] text-[#3B2618] text-xs font-extrabold shadow-sm shrink-0"
                  >
                    Consult ➔
                  </Link>
                </div>
              </div>

              {/* Two Bento Quick Access Cards */}
              <div className="grid grid-cols-2 gap-3 w-full">
                <Link
                  href="/muhurat"
                  className="p-3.5 rounded-2xl bg-[#FBF6EE] border border-[#DECBB3] hover:border-[#EAB308] shadow-2xs transition-all flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xl">✨</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FEF08A] text-[#3B2618]">
                      Today
                    </span>
                  </div>
                  <div className="mt-2">
                    <div className="text-xs font-extrabold text-[#3B2618]">Shubh Muhurat</div>
                    <div className="text-[11px] text-[#7A5E4B] mt-0.5">11:48 AM – 12:36 PM</div>
                  </div>
                </Link>

                <Link
                  href="/shop"
                  className="p-3.5 rounded-2xl bg-[#FBF6EE] border border-[#DECBB3] hover:border-[#EAB308] shadow-2xs transition-all flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xl">💎</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FEF08A] text-[#3B2618]">
                      Certified
                    </span>
                  </div>
                  <div className="mt-2">
                    <div className="text-xs font-extrabold text-[#3B2618]">Astro Gems Store</div>
                    <div className="text-[11px] text-[#7A5E4B] mt-0.5">Lab Tested Stones</div>
                  </div>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* ===================================================================== */}
        {/* 2. SERVICES BENTO: 3 Consultation Channels + 4 Vedic Tools            */}
        {/* ===================================================================== */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#3B2618]">
                Explore AstroTime Services
              </h2>
              <p className="text-xs text-[#7A5E4B]">
                Choose a live consultation channel or instant Vedic tool
              </p>
            </div>
          </div>

          {/* Primary 3 Horizontal Consultation Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {[
              {
                href: "/astrologers?channel=chat",
                icon: "💬",
                title: "Chat with Astrologer",
                desc: "Instant live text guidance with verified masters",
                cta: "Chat",
              },
              {
                href: "/astrologers?channel=call",
                icon: "📞",
                title: "Voice & Video Call",
                desc: "Private 1-on-1 audio or video consultation",
                cta: "Call",
              },
              {
                href: "/astrologers?specialization=Palmistry&channel=chat",
                icon: "✋",
                title: "Hastrekha Palm Reading",
                desc: "Share palm photos for detailed line analysis",
                cta: "Analyze",
              },
            ].map((item) => (
              <Link
                key={item.title}
                href={item.href}
                className="p-4 rounded-2xl bg-[#FBF6EE] border border-[#DECBB3] hover:border-[#EAB308] shadow-xs hover:shadow-md transition-all flex items-center justify-between gap-3 group"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-[#EFE3D3] border border-[#DECBB3] flex items-center justify-center text-2xl shrink-0">
                    {item.icon}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold text-[#3B2618] group-hover:text-[#9A5B25] truncate">
                      {item.title}
                    </h3>
                    <p className="text-[11px] text-[#7A5E4B] line-clamp-1 mt-0.5">
                      {item.desc}
                    </p>
                  </div>
                </div>
                <span className="px-3 py-1.5 rounded-xl bg-[#F7C93E] group-hover:bg-[#FACC15] text-[#3B2618] border border-[#EAB308] text-xs font-extrabold shrink-0">
                  {item.cta}
                </span>
              </Link>
            ))}
          </div>

          {/* Secondary 4 Compact Horizontal Tool Tiles */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { href: "/kundli", icon: "☸️", title: "Free Janam Kundli", sub: "D1, D9 & Dosha" },
              { href: "#horoscope", icon: "☀️", title: "Daily Horoscope", sub: "12 Zodiac Signs" },
              { href: "/muhurat", icon: "✨", title: "Shubh Muhurat", sub: "Panchang Timings" },
              { href: "/pooja", icon: "🕉️", title: "Book Vedic Pooja", sub: "Sacred Rituals" },
            ].map((tool) => (
              <Link
                key={tool.title}
                href={tool.href}
                className="p-3.5 rounded-2xl bg-[#EFE3D3]/80 border border-[#DECBB3] hover:bg-[#FBF6EE] hover:border-[#EAB308] transition-all flex items-center gap-3 group"
              >
                <span className="text-2xl shrink-0">{tool.icon}</span>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-[#3B2618] group-hover:text-[#9A5B25] truncate">
                    {tool.title}
                  </div>
                  <div className="text-[11px] text-[#7A5E4B] truncate">{tool.sub}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* ===================================================================== */}
        {/* 4. ASTROLOGER DIRECTORY: 1-col Phone, 2/3-col Laptop (HomeScreen.kt)  */}
        {/* ===================================================================== */}
        <div className="space-y-4 pt-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#3B2618]">
                Talk to Certified Astrologers
              </h2>
              <p className="text-xs text-[#7A5E4B]">
                Instant consultation with verified Vedic Pandits & Tarot Readers
              </p>
            </div>
            
            {/* Category Chips */}
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    selectedCategory === cat
                      ? "bg-[#F7C93E] text-[#3B2618] border border-[#EAB308] shadow-2xs"
                      : "bg-[#EFE3D3] text-[#7A5E4B] border border-[#DECBB3] hover:bg-[#EAD9C3]"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Astrologers Grid: Elevated Warm Creamish Brown Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredAstrologers.slice(0, 6).map((astro) => (
              <div
                key={astro.id}
                className="bg-[#FBF6EE] rounded-3xl border border-[#DECBB3] shadow-sm hover:border-[#EAB308] hover:shadow-md transition-all overflow-hidden flex flex-col justify-between"
              >
                <div className="p-4 flex items-center gap-3.5 bg-gradient-to-r from-[#EFE3D3]/70 to-transparent">
                  <div className="relative w-16 h-16 rounded-2xl overflow-hidden bg-gradient-to-br from-amber-100 to-amber-200 flex-shrink-0 border-2 border-[#EAB308]">
                    {astro.avatar_url ? (
                      <img
                        src={astro.avatar_url}
                        alt={astro.display_name}
                        className="w-full h-full object-cover object-top"
                        onError={(e) => {
                          const target = e.currentTarget;
                          target.onerror = null;
                          target.style.display = 'none';
                          const fallback = target.parentElement?.querySelector('.astro-home-fallback');
                          if (fallback) (fallback as HTMLElement).style.display = 'flex';
                        }}
                      />
                    ) : null}
                    <div
                      className={`w-full h-full items-center justify-center font-bold text-lg text-[#4A2C18] bg-[#EAD9C3] astro-home-fallback ${
                        astro.avatar_url ? 'hidden' : 'flex'
                      }`}
                    >
                      {(astro.display_name || 'A').trim().charAt(0).toUpperCase()}
                    </div>
                    {astro.is_online && (
                      <span className="absolute bottom-0.5 right-0.5 w-3.5 h-3.5 bg-emerald-500 border-2 border-[#FBF6EE] rounded-full" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-extrabold text-[#3B2618] truncate">
                        {astro.display_name}
                      </h4>
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[#FEF08A] text-[#4A2C18] text-[10px] font-bold shrink-0">
                        <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                        {astro.rating ? Number(astro.rating).toFixed(1) : "5.0"}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#7A5E4B] truncate mt-0.5">
                      {astro.specializations?.join(" • ") || "Vedic • Kundli • Tarot"}
                    </p>
                    <p className="text-[11px] text-[#5A3E2B] font-medium mt-1">
                      {astro.experience_years || 5} yrs exp • {astro.languages?.slice(0, 2).join(", ") || "Hindi, English"}
                    </p>
                  </div>
                </div>

                <div className="px-4 py-3 border-t border-[#DECBB3]/60 flex items-center justify-between bg-[#F5ECE0]/50">
                  <div>
                    <span className="text-sm font-extrabold text-[#3B2618]">
                      ₹{astro.per_minute_rate || 25}
                    </span>
                    <span className="text-[11px] text-[#7A5E4B]">/min</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/astrologers/${astro.id}`}
                      className="px-3 py-1.5 rounded-xl bg-[#EFE3D3] hover:bg-[#EAD9C3] text-[#3B2618] border border-[#DECBB3] text-xs font-bold transition-colors"
                    >
                      Profile
                    </Link>
                    <Link
                      href={`/chat/${astro.id}`}
                      className="px-4 py-1.5 rounded-xl bg-[#F7C93E] hover:bg-[#FACC15] text-[#3B2618] border border-[#EAB308] text-xs font-extrabold shadow-2xs transition-colors"
                    >
                      Chat ➔
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="text-center pt-2">
            <Link
              href="/astrologers?channel=chat"
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#9A5B25] hover:underline"
            >
              <span>View All 50+ Certified Astrologers</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* ===================================================================== */}
        {/* 5. DAILY HOROSCOPE: 12-Zodiac Grid (HomeScreen.kt line 1350-1450)     */}
        {/* ===================================================================== */}
        <div id="horoscope" className="space-y-4 pt-4 border-t border-[#DECBB3]/60">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#3B2618]">
              Daily Horoscope Predictions
            </h2>
            <p className="text-xs text-[#7A5E4B]">
              Select your zodiac sign for personalized Vedic planetary forecasts
            </p>
          </div>

          {/* 12 Zodiac Sign Grid: 4 cols Phone, 6 cols Tablet, 12 cols Laptop */}
          <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-2 sm:gap-2.5">
            {ZODIAC_SIGNS.map((z) => (
              <button
                key={z.name}
                onClick={() => setSelectedSign(z.name)}
                className={`p-2.5 rounded-2xl flex flex-col items-center text-center border transition-all cursor-pointer ${
                  selectedSign === z.name
                    ? "bg-[#FEF08A] border-[#F7C93E] shadow-xs scale-105"
                    : "bg-[#FBF6EE] border-[#DECBB3]/80 hover:bg-[#EFE3D3]"
                }`}
              >
                <span className="text-2xl select-none">{z.icon}</span>
                <span className="text-xs font-bold text-[#3B2618] mt-1 truncate w-full">
                  {z.name}
                </span>
                <span className="text-[10px] text-[#7A5E4B] -mt-0.5">{z.sanskrit}</span>
              </button>
            ))}
          </div>

          {/* Forecast Box */}
          <div className="p-5 rounded-3xl bg-[#3B2618] text-[#FBF6EE] border border-[#5C3A21] shadow-md space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs sm:text-sm font-bold text-[#FEF08A]">
                {selectedSign} ({ZODIAC_SIGNS.find((z) => z.name === selectedSign)?.sanskrit}) Today&apos;s Forecast
              </span>
              <span className="text-xs font-extrabold text-[#3B2618] bg-[#F7C93E] px-3 py-0.5 rounded-full">
                Today
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#FBF6EE]/90 leading-relaxed">
              {horoscopePrediction}
            </p>
          </div>
        </div>

        {/* ===================================================================== */}
        {/* 6. OUR SERVICES HORIZONTAL/GRID (HomeScreen.kt line 1250-1320)         */}
        {/* ===================================================================== */}
        <div className="space-y-4 pt-2 border-t border-[#DECBB3]/60">
          <h2 className="text-lg sm:text-xl font-bold text-[#3B2618]">
            Sacred Rituals & Astrological Reports
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 sm:gap-4">
            <Link
              href="/#horoscope"
              className="p-4 rounded-2xl bg-[#EFE3D3] border border-[#DECBB3] flex flex-col items-center text-center hover:bg-[#FEF08A] transition-all group"
            >
              <span className="text-3xl mb-1.5 select-none">☀️</span>
              <span className="text-xs sm:text-sm font-bold text-[#3B2618] group-hover:text-[#9A5B25]">Daily Horoscope</span>
              <span className="text-[11px] text-[#7A5E4B] mt-0.5">Free Daily Insights</span>
            </Link>

            <Link
              href="/shop"
              className="p-4 rounded-2xl bg-[#EFE3D3] border border-[#DECBB3] flex flex-col items-center text-center hover:bg-[#FEF08A] transition-all group"
            >
              <span className="text-3xl mb-1.5 select-none">💎</span>
              <span className="text-xs sm:text-sm font-bold text-[#3B2618] group-hover:text-[#9A5B25]">Astro Gems & Stones</span>
              <span className="text-[11px] text-[#7A5E4B] mt-0.5">Certified Navratna</span>
            </Link>

            <Link
              href="/pooja"
              className="p-4 rounded-2xl bg-[#EFE3D3] border border-[#DECBB3] flex flex-col items-center text-center hover:bg-[#FEF08A] transition-all group"
            >
              <span className="text-3xl mb-1.5 text-[#A21CAF] font-bold select-none">ॐ</span>
              <span className="text-xs sm:text-sm font-bold text-[#3B2618] group-hover:text-[#9A5B25]">Book a Pooja</span>
              <span className="text-[11px] text-[#7A5E4B] mt-0.5">Temple Rituals</span>
            </Link>

            <Link
              href="/kundli"
              className="p-4 rounded-2xl bg-[#EFE3D3] border border-[#DECBB3] flex flex-col items-center text-center hover:bg-[#FEF08A] transition-all group"
            >
              <span className="text-3xl mb-1.5 select-none">☸️</span>
              <span className="text-xs sm:text-sm font-bold text-[#3B2618] group-hover:text-[#9A5B25]">Free Janam Kundli</span>
              <span className="text-[11px] text-[#7A5E4B] mt-0.5">Birth Chart Analysis</span>
            </Link>

            <Link
              href="/muhurat"
              className="p-4 rounded-2xl bg-[#EFE3D3] border border-[#DECBB3] flex flex-col items-center text-center hover:bg-[#FEF08A] transition-all group"
            >
              <span className="text-3xl mb-1.5 select-none">✨</span>
              <span className="text-xs sm:text-sm font-bold text-[#3B2618] group-hover:text-[#9A5B25]">Shubh Muhurat</span>
              <span className="text-[11px] text-[#7A5E4B] mt-0.5">Auspicious Dates 2026</span>
            </Link>
          </div>
        </div>

        {/* ===================================================================== */}
        {/* 6B. ASTRO SHOP & GEMSTONES SHOWCASE                                   */}
        {/* ===================================================================== */}
        <div className="space-y-4 pt-2 border-t border-[#DECBB3]/60">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#3B2618] flex items-center gap-2">
                <span>💎</span> Astro Gems & Planetary Stones
              </h2>
              <p className="text-xs sm:text-sm text-[#7A5E4B]">
                Astrologer-recommended, 100% lab certified natural gemstones & energised healing stones
              </p>
            </div>
            <Link
              href="/shop"
              className="text-xs sm:text-sm font-bold text-[#9A5B25] hover:underline flex items-center gap-1"
            >
              View All Stones →
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-4">
            <Link
              href="/shop"
              className="bg-[#FBF6EE] rounded-2xl border border-[#DECBB3] p-3.5 hover:shadow-md transition-all group flex flex-col justify-between"
            >
              <div className="aspect-square w-full rounded-xl overflow-hidden bg-amber-50 mb-2.5">
                <img
                  src="/images/shop/yellow-sapphire-pukhraj.jpg"
                  alt="Yellow Sapphire Pukhraj"
                  loading="lazy"
                  onError={(e) => {
                    const target = e.currentTarget;
                    target.onerror = null;
                    target.src = "/images/shop/store-fallback.svg";
                  }}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
              </div>
              <span className="text-[10px] font-bold text-[#9A5B25] uppercase tracking-wider">Jupiter (Guru)</span>
              <h3 className="text-xs sm:text-sm font-bold text-[#3B2618] line-clamp-1">Yellow Sapphire (Pukhraj)</h3>
              <p className="text-[11px] text-[#7A5E4B] line-clamp-1">Wealth & Marriage</p>
              <div className="mt-2 pt-2 border-t border-zinc-100 flex items-center justify-between">
                <span className="text-xs sm:text-sm font-extrabold text-[#3B2618]">₹4,500</span>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">Certified</span>
              </div>
            </Link>

            <Link
              href="/shop"
              className="bg-[#FBF6EE] rounded-2xl border border-[#DECBB3] p-3.5 hover:shadow-md transition-all group flex flex-col justify-between"
            >
              <div className="aspect-square w-full rounded-xl overflow-hidden bg-amber-50 mb-2.5">
                <img
                  src="/images/shop/blue-sapphire-neelam.jpg"
                  alt="Blue Sapphire Neelam"
                  loading="lazy"
                  onError={(e) => {
                    const target = e.currentTarget;
                    target.onerror = null;
                    target.src = "/images/shop/store-fallback.svg";
                  }}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
              </div>
              <span className="text-[10px] font-bold text-[#9A5B25] uppercase tracking-wider">Saturn (Shani)</span>
              <h3 className="text-xs sm:text-sm font-bold text-[#3B2618] line-clamp-1">Royal Blue Sapphire (Neelam)</h3>
              <p className="text-[11px] text-[#7A5E4B] line-clamp-1">Career & Sade Sati Shield</p>
              <div className="mt-2 pt-2 border-t border-zinc-100 flex items-center justify-between">
                <span className="text-xs sm:text-sm font-extrabold text-[#3B2618]">₹5,999</span>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">Certified</span>
              </div>
            </Link>

            <Link
              href="/shop"
              className="bg-[#FBF6EE] rounded-2xl border border-[#DECBB3] p-3.5 hover:shadow-md transition-all group flex flex-col justify-between"
            >
              <div className="aspect-square w-full rounded-xl overflow-hidden bg-amber-50 mb-2.5">
                <img
                  src="/images/shop/burmese-ruby-manikya.jpg"
                  alt="Natural Ruby Manikya"
                  loading="lazy"
                  onError={(e) => {
                    const target = e.currentTarget;
                    target.onerror = null;
                    target.src = "/images/shop/store-fallback.svg";
                  }}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
              </div>
              <span className="text-[10px] font-bold text-[#9A5B25] uppercase tracking-wider">Sun (Surya)</span>
              <h3 className="text-xs sm:text-sm font-bold text-[#3B2618] line-clamp-1">Natural Ruby (Manikya)</h3>
              <p className="text-[11px] text-[#7A5E4B] line-clamp-1">Vitality & Leadership</p>
              <div className="mt-2 pt-2 border-t border-zinc-100 flex items-center justify-between">
                <span className="text-xs sm:text-sm font-extrabold text-[#3B2618]">₹3,999</span>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">Certified</span>
              </div>
            </Link>

            <Link
              href="/shop"
              className="bg-[#FBF6EE] rounded-2xl border border-[#DECBB3] p-3.5 hover:shadow-md transition-all group flex flex-col justify-between"
            >
              <div className="aspect-square w-full rounded-xl overflow-hidden bg-amber-50 mb-2.5">
                <img
                  src="/images/shop/zambian-emerald-panna.jpg"
                  alt="Emerald Panna"
                  loading="lazy"
                  onError={(e) => {
                    const target = e.currentTarget;
                    target.onerror = null;
                    target.src = "/images/shop/store-fallback.svg";
                  }}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
              </div>
              <span className="text-[10px] font-bold text-[#9A5B25] uppercase tracking-wider">Mercury (Budh)</span>
              <h3 className="text-xs sm:text-sm font-bold text-[#3B2618] line-clamp-1">Natural Emerald (Panna)</h3>
              <p className="text-[11px] text-[#7A5E4B] line-clamp-1">Intellect & Business</p>
              <div className="mt-2 pt-2 border-t border-zinc-100 flex items-center justify-between">
                <span className="text-xs sm:text-sm font-extrabold text-[#3B2618]">₹3,499</span>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">Certified</span>
              </div>
            </Link>
          </div>
        </div>

        {/* ===================================================================== */}
        {/* 7. TESTIMONIALS & BLOG: 3 Columns on Laptop (HomeScreen.kt)          */}
        {/* ===================================================================== */}
        <div className="pt-2 border-t border-[#DECBB3]/60 space-y-6">
          {/* Testimonials */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg sm:text-xl font-bold text-[#3B2618]">
                What Our Seekers Say
              </h2>
              <button
                onClick={() => setShowReviewsDialog(true)}
                className="text-xs sm:text-sm font-bold text-[#9A5B25] hover:underline cursor-pointer"
              >
                View All Reviews
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-4">
              {SAMPLE_TESTIMONIALS.map((t) => (
                <div
                  key={t.name}
                  className="p-4 bg-[#FBF6EE] rounded-2xl border border-[#DECBB3] shadow-2xs space-y-2 flex flex-col justify-between"
                >
                  <p className="text-xs sm:text-sm text-[#5A3E2B] leading-relaxed italic">
                    &ldquo;{t.review}&rdquo;
                  </p>
                  <div className="flex items-center justify-between pt-2 border-t border-[#DECBB3]/40">
                    <div>
                      <span className="text-xs font-bold text-[#3B2618] block">{t.name}</span>
                      <span className="text-[10px] text-[#7A5E4B]">{t.city}</span>
                    </div>
                    <span className="text-amber-500 text-xs font-bold">★★★★★</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Blogs */}
          <div id="blog" className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <h2 className="text-lg sm:text-xl font-bold text-[#3B2618]">
                Astrology Blog & Vedic Wisdom
              </h2>
              <button
                onClick={() => setShowAllBlogsDialog(true)}
                className="text-xs sm:text-sm font-bold text-[#9A5B25] hover:underline cursor-pointer"
              >
                All Articles
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-4">
              {SAMPLE_BLOGS.map((b) => (
                <div
                  key={b.title}
                  onClick={() => setSelectedBlog(b)}
                  className="p-4 bg-[#FBF6EE] rounded-2xl border border-[#DECBB3] shadow-2xs hover:border-[#F7C93E] hover:shadow-sm transition-all cursor-pointer space-y-1.5 flex flex-col justify-between"
                >
                  <div>
                    <span className="text-[10px] font-bold text-[#9A5B25] uppercase tracking-wider">
                      {b.category}
                    </span>
                    <h4 className="text-xs sm:text-sm font-bold text-[#3B2618] mt-1 leading-snug">
                      {b.title}
                    </h4>
                    <p className="text-[11px] text-[#7A5E4B] line-clamp-2 mt-1">
                      {b.preview}
                    </p>
                  </div>
                  <div className="flex justify-between items-center text-[10px] text-[#7A5E4B] pt-2 border-t border-[#DECBB3]/40">
                    <span>By {b.author}</span>
                    <span className="text-[#9A5B25] font-bold">Read Article ➔</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ===================================================================== */}
        {/* 8. FAQ ACCORDION                                                      */}
        {/* ===================================================================== */}
        <div className="space-y-3 pt-4 border-t border-[#DECBB3]/60">
          <h2 className="text-lg sm:text-xl font-bold text-[#3B2618]">
            Frequently Asked Questions
          </h2>
          <div className="space-y-2">
            {[
              {
                q: "How does the First Free Chat consultation work?",
                a: "New seekers get an instant introductory session with a certified Vedic astrologer completely free. Simply tap 'Start Free Chat' or 'Chat Now' and connect with any online astrologer.",
              },
              {
                q: "Are the astrologers verified and authentic?",
                a: "Yes. Every astrologer undergoes a strict 4-stage interview, certificate verification, and test consultation process before being onboarded on AstroTime.",
              },
              {
                q: "Is my consultation private and confidential?",
                a: "100%. All chats and audio calls are end-to-end encrypted. We never share your personal birth details with any third parties.",
              },
            ].map((faq, i) => (
              <div
                key={i}
                className="p-4 bg-[#FBF6EE] rounded-2xl border border-[#DECBB3] shadow-2xs cursor-pointer"
                onClick={() => setExpandedFaq(expandedFaq === i ? null : i)}
              >
                <div className="flex items-center justify-between text-xs sm:text-sm font-bold text-[#3B2618]">
                  <span>{faq.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#7A5E4B] transition-transform ${
                      expandedFaq === i ? "rotate-180" : ""
                    }`}
                  />
                </div>
                {expandedFaq === i && (
                  <p className="text-xs sm:text-sm text-[#5A3E2B] mt-2 pt-2 border-t border-[#DECBB3]/60 leading-relaxed">
                    {faq.a}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* ===================================================================== */}
        {/* 9. 1:1 FOOTER SECTION (HomeScreen.kt line 2318-2454)                  */}
        {/* ===================================================================== */}
        <footer className="pt-8 border-t border-[#DECBB3]/60 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 text-xs">
            {/* Column 1: Brand & SEO */}
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl overflow-hidden bg-[#FFE814] border border-amber-300 flex items-center justify-center">
                  <img
                    src="/images/app_logo.png"
                    alt="AstroTime Logo"
                    className="w-full h-full object-cover scale-110"
                  />
                </div>
                <div>
                  <span className="text-base font-bold text-[#3B2618]">AstroTime</span>
                  <p className="text-[11px] text-[#3B2618]/70 -mt-0.5">ఆస్ట్రోటైమ్</p>
                </div>
              </div>
              <p className="text-xs text-[#7A5E4B] leading-relaxed">
                AstroTime is the best astrology website for online Astrology predictions. Talk to Astrologer on call and get answers to all your worries by seeing the future life through Astrology Kundli Predictions from the best Astrologers from India.
              </p>
            </div>

            {/* Column 2: Horoscope Links */}
            <div>
              <h5 className="font-bold text-[#3B2618] tracking-wider uppercase mb-2">
                HOROSCOPE
              </h5>
              <div className="flex flex-col space-y-1.5 text-[#5A3E2B]">
                {["Daily Horoscope", "Yesterday's Horoscope", "Tomorrow's Horoscope", "Weekly Horoscope", "Monthly Horoscope"].map(
                  (l) => (
                    <a key={l} href="#horoscope" className="hover:text-[#3B2618]">
                      {l}
                    </a>
                  )
                )}
              </div>
            </div>

            {/* Column 3: Corporate Info */}
            <div>
              <h5 className="font-bold text-[#3B2618] tracking-wider uppercase mb-2">
                CORPORATE INFO
              </h5>
              <div className="flex flex-col space-y-1.5 text-[#5A3E2B]">
                {[
                  "Refund & Cancellation Policy",
                  "Terms & Conditions",
                  "Privacy Policy",
                  "Disclaimer",
                  "About Us",
                  "Pricing Policy",
                ].map((l) => (
                  <button
                    key={l}
                    onClick={() => handleCorporateClick(l)}
                    className="text-left hover:text-[#9A5B25] font-medium cursor-pointer"
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            {/* Column 4: Portals & Contact */}
            <div className="space-y-3">
              <div>
                <h5 className="font-bold text-[#3B2618] tracking-wider uppercase mb-2">
                  PLATFORM ACCESS
                </h5>
                <div className="space-y-1.5">
                  <Link href="/astrologers" className="block text-[#9A5B25] font-bold hover:underline">
                    Astrologer Portal & Login ➔
                  </Link>
                  <Link href="/admin" className="block text-purple-700 font-bold hover:underline">
                    Central Admin Console ➔
                  </Link>
                </div>
              </div>

              <div>
                <h5 className="font-bold text-[#3B2618] tracking-wider uppercase mb-1">
                  CONTACT US
                </h5>
                <div className="space-y-1 text-xs">
                  <a
                    href="mailto:astrotime.official999@gmail.com"
                    className="block text-[#4A2C18] font-semibold hover:text-[#9A5B25] transition-colors break-all"
                  >
                    ✉️ astrotime.official999@gmail.com
                  </a>
                  <Link
                    href="/astrologers?channel=chat"
                    className="block text-[#5A3E2B] hover:text-[#3B2618] transition-colors"
                  >
                    💬 24x7 Live Chat Support
                  </Link>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[#DECBB3]/60 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#7A5E4B]">
            <p>© {new Date().getFullYear()} AstroTime. All rights reserved.</p>
            <div className="flex items-center gap-3">
              <span>100% Confidential & Secure</span>
              <span>•</span>
              <span>24x7 Vedic Guidance</span>
            </div>
          </div>
        </footer>
      </div>

      {/* ========================================================================= */}
      {/* 10. COMPACT CORNER FLOATING ACTION WIDGET (Desktop only)                  */}
      {/* ========================================================================= */}
      <div className="hidden md:block fixed bottom-4 right-4 z-40">
        <div className="p-2.5 sm:p-3 bg-[#3B2618] text-[#FBF6EE] rounded-2xl border border-[#854D1E] shadow-2xl flex items-center gap-3">
          <div className="w-9 h-9 rounded-full overflow-hidden border border-[#F7C93E] flex-shrink-0 bg-[#FFE814]">
            <img
              src="/images/app_logo.png"
              alt="AstroTime Logo"
              className="w-full h-full object-cover scale-105"
            />
          </div>
          <div className="hidden sm:block pr-1">
            <div className="text-xs font-extrabold text-[#FBF6EE] leading-tight">
              AstroTime Live
            </div>
            <div className="text-[10px] text-[#FEF08A]">
              Instant Vedic Connect
            </div>
          </div>
          <Link
            href="/astrologers?channel=chat"
            className="px-4 py-2 rounded-xl bg-[#F7C93E] hover:bg-[#FACC15] text-[#3B2618] font-extrabold text-xs shadow-xs transition-all flex-shrink-0"
          >
            Chat Now ➔
          </Link>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* CORPORATE INFO MODAL DIALOG (HomeScreen.kt line 291-324)                  */}
      {/* ========================================================================= */}
      {corporateTitle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-[#FBF6EE] rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-[#DECBB3] max-h-[85vh] flex flex-col">
            <h3 className="text-base font-bold text-[#9A5B25]">{corporateTitle}</h3>
            <div className="flex-1 overflow-y-auto text-xs text-[#5A3E2B] leading-relaxed whitespace-pre-line pr-1">
              {corporateContent}
            </div>
            <div className="pt-2 flex items-center justify-between gap-2">
              {corporateTitle === "Privacy Policy" ? (
                <Link
                  href="/privacy"
                  className="px-3.5 py-2 rounded-xl bg-[#F7C93E] hover:bg-[#FACC15] text-xs font-bold text-[#3B2618] border border-[#EAB308] transition-colors"
                >
                  Full Policy Page ➔
                </Link>
              ) : <div />}
              <button
                onClick={() => setCorporateTitle(null)}
                className="px-4 py-2 rounded-xl bg-[#FEF08A] hover:bg-[#FDE047] text-xs font-bold text-[#4A2C18] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* REVIEWS MODAL DIALOG (HomeScreen.kt line 2618-2699)                       */}
      {/* ========================================================================= */}
      {showReviewsDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-[#FBF6EE] rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-[#DECBB3] max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#9A5B25]">Customer Reviews</h3>
              <span className="text-xs font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full border border-[#DECBB3]">
                4.8 ★ Trusted
              </span>
            </div>
            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {SAMPLE_TESTIMONIALS.map((t) => (
                <div key={t.name} className="p-3 bg-[#EFE3D3] rounded-xl text-xs space-y-1">
                  <div className="flex justify-between font-bold">
                    <span>{t.name} ({t.city})</span>
                    <span className="text-amber-500">★★★★★</span>
                  </div>
                  <p className="text-[#5A3E2B]">{t.review}</p>
                </div>
              ))}
            </div>
            <div className="pt-2 text-right">
              <button
                onClick={() => setShowReviewsDialog(false)}
                className="px-4 py-2 rounded-xl bg-[#FEF08A] hover:bg-[#FDE047] text-xs font-bold text-[#4A2C18] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* BLOG DETAIL DIALOG (HomeScreen.kt line 2502-2559)                         */}
      {/* ========================================================================= */}
      {selectedBlog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-[#FBF6EE] rounded-3xl max-w-md w-full p-6 space-y-3 shadow-2xl border border-[#DECBB3] max-h-[85vh] flex flex-col">
            <span className="text-[10px] font-bold text-[#9A5B25] uppercase tracking-wider">
              {selectedBlog.category}
            </span>
            <h3 className="text-sm font-bold text-[#3B2618]">{selectedBlog.title}</h3>
            <div className="flex justify-between text-[10px] text-[#7A5E4B] pb-2 border-b border-[#DECBB3]/60">
              <span>By {selectedBlog.author}</span>
              <span>{selectedBlog.date}</span>
            </div>
            <div className="flex-1 overflow-y-auto text-xs text-[#5A3E2B] leading-relaxed pr-1">
              {selectedBlog.content}
            </div>
            <div className="pt-2 text-right">
              <button
                onClick={() => setSelectedBlog(null)}
                className="px-4 py-2 rounded-xl bg-[#FEF08A] hover:bg-[#FDE047] text-xs font-bold text-[#4A2C18] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <DownloadAppModal open={downloadOpen} onClose={() => setDownloadOpen(false)} />
    </div>
  );
}
