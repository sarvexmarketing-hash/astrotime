"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { poojaService } from "@/services/pooja";
import { astrologyService } from "@/services/astrology";
import { PoojaService as PoojaItem } from "@/lib/types";
import { SEED_POOJA_AND_SHOP } from "@/lib/mock-store";
import {
  Search,
  Calendar,
  X,
  CheckCircle,
  Loader2,
  Clock,
  Sparkles,
  History,
  Menu,
  User,
  ArrowRight,
  Star,
} from "lucide-react";

const MUHURTHAM_OPTIONS = [
  {
    id: "griha-pravesh",
    title: "Griha Pravesh Muhurtham",
    subtitle: "Housewarming & New Home Entry",
    icon: "🏡",
  },
  {
    id: "vivaha",
    title: "Vivaha (Marriage) Muhurtham",
    subtitle: "Auspicious Wedding & Engagement Rituals",
    icon: "💍",
  },
  {
    id: "vyapar",
    title: "Vyapar & Office Opening",
    subtitle: "Business Launch & Lakshmi Poojan",
    icon: "💼",
  },
  {
    id: "vahan",
    title: "Vahan (Vehicle) Muhurtham",
    subtitle: "New Vehicle Blessing & Safe Journeys",
    icon: "🚗",
  },
  {
    id: "bhoomi",
    title: "Bhoomi Poojan Muhurtham",
    subtitle: "Foundation Laying & Land Worship",
    icon: "🪔",
  },
  {
    id: "namakaran",
    title: "Namakaran & Vidyaarambh",
    subtitle: "Naming Ceremony & Education Start",
    icon: "👶",
  },
  {
    id: "abhijit",
    title: "Daily Abhijit Shubh Muhurat",
    subtitle: "Universal Auspicious Midday Window",
    icon: "☀️",
  },
];

interface RemedyFeatureCard {
  key: string;
  title: string;
  subtitle: string;
  ribbon?: string;
  image: string;
  href?: string;
  action?: "muhurtham_pooja" | "scroll_pooja" | "horoscope";
}

const WEBSITE_REMEDY_FEATURES: RemedyFeatureCard[] = [
  {
    key: "muhurtham-pooja",
    title: "Muhurtam Pooja",
    subtitle: "Choose Which Muhurtham",
    ribbon: "SHUBH MUHURTAM",
    image:
      "https://images.unsplash.com/photo-1583089892943-e02e5b017b6a?w=600&auto=format&fit=crop&q=80",
    action: "muhurtham_pooja",
  },
  {
    key: "vedic-pooja",
    title: "Pooja",
    subtitle: "Verified Pandit Rituals",
    ribbon: "TRENDING",
    image:
      "https://images.unsplash.com/photo-1609358905581-e5382c4731bd?w=600&auto=format&fit=crop&q=80",
    action: "scroll_pooja",
  },
  {
    key: "astro-gems",
    title: "Astro Gems & Store",
    subtitle: "Certified Ratna & Mala",
    image:
      "https://images.unsplash.com/photo-1515562141207-7a88fb7ce338?w=600&auto=format&fit=crop&q=80",
    href: "/shop",
  },
  {
    key: "shubh-muhurat",
    title: "Shubh Muhurat",
    subtitle: "Panchang & Choghadiya",
    image: "/images/pandit_astrotime_1.jpg",
    href: "/muhurat",
  },
  {
    key: "janam-kundli",
    title: "Janam Kundli & Matching",
    subtitle: "Birth Chart & Dosha Check",
    ribbon: "FREE SERVICE",
    image: "/images/pandit_astrotime_3.jpg",
    href: "/kundli",
  },
  {
    key: "palm-reading",
    title: "Palm Reading",
    subtitle: "Hastrekha Life Analysis",
    image: "/images/astrologer_female_2.jpg",
    href: "/palm-reading",
  },
  {
    key: "daily-horoscope",
    title: "Daily Horoscope",
    subtitle: "12 Rashi Predictions",
    image: "/images/astrologer_jyotish_3.jpg",
    href: "/#horoscope",
  },
  {
    key: "consult-astrologer",
    title: "Chat & Call Astrologer",
    subtitle: "24×7 Live Guidance",
    ribbon: "STARTS AT ₹20/MIN",
    image: "/images/pandit_astrotime_2.jpg",
    href: "/astrologers",
  },
];

export default function PoojaPage() {
  const router = useRouter();
  const [services, setServices] = useState<PoojaItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchActive, setIsSearchActive] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState("All");

  // Booking + Muhurtam Pooja Modal State
  const [bookingModalPooja, setBookingModalPooja] = useState<PoojaItem | null>(
    null
  );
  const [isMuhurtamMode, setIsMuhurtamMode] = useState(false);
  const [selectedMuhurtham, setSelectedMuhurtham] = useState(
    MUHURTHAM_OPTIONS[0].title
  );
  const [gotra, setGotra] = useState("");
  const [sankalp, setSankalp] = useState("");
  const [preferredDate, setPreferredDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [muhuratWindow, setMuhuratWindow] = useState<{
    abhijit: string;
    rahu: string;
  }>({
    abhijit: "11:54 AM – 12:46 PM",
    rahu: "04:30 PM – 06:00 PM",
  });
  const [loadingMuhurat, setLoadingMuhurat] = useState(false);
  const [isBooking, setIsBooking] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState<string | null>(null);

  const categories = [
    "All",
    "Muhurtam Pooja",
    "Dosha Shanti",
    "Wealth & Prosperity",
    "Health & Longevity",
    "Griha & Vastu",
  ];

  useEffect(() => {
    loadPoojas();
  }, []);

  useEffect(() => {
    if (!bookingModalPooja || !preferredDate) return;
    setLoadingMuhurat(true);
    astrologyService
      .calculateMuhurat({ date: preferredDate })
      .then((data) => {
        setMuhuratWindow({
          abhijit: data?.abhijit_muhurat
            ? `${data.abhijit_muhurat.start} – ${data.abhijit_muhurat.end}`
            : "11:54 AM – 12:46 PM",
          rahu: data?.rahu_kaal
            ? `${data.rahu_kaal.start} – ${data.rahu_kaal.end}`
            : "04:30 PM – 06:00 PM",
        });
      })
      .catch(() => {})
      .finally(() => setLoadingMuhurat(false));
  }, [bookingModalPooja, preferredDate]);

  const loadPoojas = async () => {
    try {
      setIsLoading(true);
      const list = await poojaService.listServices();
      setServices(list && list.length > 0 ? list : SEED_POOJA_AND_SHOP);
    } catch (err) {
      console.error("Failed to load pooja services:", err);
      setServices(SEED_POOJA_AND_SHOP);
    } finally {
      setIsLoading(false);
    }
  };

  // Pure Pooja rituals for the interactive Pooja & Muhurtam catalog
  const poojaOnlyList = useMemo(() => {
    const raw = services.filter((s: any) => {
      const cat = (s.category || "").toLowerCase();
      return (
        cat === "pooja" ||
        s.name.toLowerCase().includes("pooja") ||
        s.name.toLowerCase().includes("havan")
      );
    });
    return raw.length > 0 ? raw : SEED_POOJA_AND_SHOP.slice(0, 4);
  }, [services]);

  // Real store products for Top Selling Products strip
  const topProducts = useMemo(() => {
    const raw = services.filter((s: any) => {
      const cat = (s.category || "").toLowerCase();
      return cat && cat !== "pooja";
    });
    return raw.length > 0
      ? raw
      : SEED_POOJA_AND_SHOP.filter((i) => i.category !== "Pooja");
  }, [services]);

  const filteredFeatures = useMemo(() => {
    if (!searchQuery.trim()) return WEBSITE_REMEDY_FEATURES;
    const q = searchQuery.toLowerCase();
    return WEBSITE_REMEDY_FEATURES.filter(
      (f) =>
        f.title.toLowerCase().includes(q) ||
        f.subtitle.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const filteredPoojas = useMemo(() => {
    return poojaOnlyList.filter((p) => {
      const matchesSearch =
        searchQuery === "" ||
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.description?.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory =
        selectedCategory === "All" ||
        selectedCategory === "Muhurtam Pooja" ||
        p.name.toLowerCase().includes(selectedCategory.toLowerCase()) ||
        p.description?.toLowerCase().includes(selectedCategory.toLowerCase()) ||
        (selectedCategory === "Wealth & Prosperity" &&
          (p.name.toLowerCase().includes("lakshmi") ||
            p.name.toLowerCase().includes("ganapati"))) ||
        (selectedCategory === "Dosha Shanti" &&
          p.name.toLowerCase().includes("navagraha")) ||
        (selectedCategory === "Health & Longevity" &&
          p.name.toLowerCase().includes("rudrabhishek")) ||
        (selectedCategory === "Griha & Vastu" &&
          (p.name.toLowerCase().includes("ganapati") ||
            p.name.toLowerCase().includes("lakshmi")));
      return matchesSearch && matchesCategory;
    });
  }, [poojaOnlyList, searchQuery, selectedCategory]);

  const openMuhurtamPoojaModal = (pooja?: PoojaItem) => {
    setBookingSuccess(null);
    setIsMuhurtamMode(true);
    setBookingModalPooja(pooja || poojaOnlyList[0] || SEED_POOJA_AND_SHOP[0]);
  };

  const openRegularPoojaModal = (pooja: PoojaItem) => {
    setBookingSuccess(null);
    setIsMuhurtamMode(selectedCategory === "Muhurtam Pooja");
    setBookingModalPooja(pooja);
  };

  const handleBookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingModalPooja) return;

    const fullSankalp = isMuhurtamMode
      ? `Muhurtham: ${selectedMuhurtham} (${muhuratWindow.abhijit}) | ${
          sankalp || "Family peace, prosperity & auspicious blessings"
        }`
      : sankalp || "Family peace and prosperity";

    try {
      setIsBooking(true);
      await poojaService.bookService({
        pooja_service_id: bookingModalPooja.id,
        scheduled_date:
          preferredDate || new Date().toISOString().split("T")[0],
        devotee_names: ["Seeker"],
        gotra: gotra || "Kashyapa",
        sankalp: fullSankalp,
      });
      setBookingSuccess(
        isMuhurtamMode
          ? `${bookingModalPooja.name} booked for ${selectedMuhurtham}!`
          : `Pooja "${bookingModalPooja.name}" booked successfully!`
      );
      setTimeout(() => {
        setBookingModalPooja(null);
        setBookingSuccess(null);
        setGotra("");
        setSankalp("");
      }, 2000);
    } catch (err: any) {
      alert(err.message || "Failed to book pooja.");
    } finally {
      setIsBooking(false);
    }
  };

  const storeQuickTiles = [
    {
      label: "All Gemstones",
      href: "/shop?category=Gemstones",
      image:
        SEED_POOJA_AND_SHOP.find((i) => i.category === "Gemstones")
          ?.image_url || "/images/pandit_astrotime_1.jpg",
    },
    {
      label: "Rudraksha",
      href: "/shop?category=Rudraksha",
      image:
        SEED_POOJA_AND_SHOP.find((i) => i.category === "Rudraksha")
          ?.image_url || "/images/pandit_astrotime_2.jpg",
    },
    {
      label: "Crystals",
      href: "/shop?category=Crystals",
      image:
        SEED_POOJA_AND_SHOP.find((i) => i.category === "Crystals")?.image_url ||
        "/images/pandit_astrotime_3.jpg",
    },
    {
      label: "Sacred Yantras",
      href: "/shop?category=Yantras",
      image:
        SEED_POOJA_AND_SHOP.find((i) => i.category === "Yantras")?.image_url ||
        "/images/pandit_astrotime_1.jpg",
    },
  ];

  return (
    <div className="min-h-screen bg-[#F5ECE0] text-[#3B2618] pb-28">
      {/* Mobile Remedies Header (Matches AstroRemedy reference in Creamish Brown) */}
      <header className="sticky top-0 z-40 bg-[#FBF6EE]/95 backdrop-blur-md border-b border-[#DECBB3]/80 md:hidden">
        <div className="px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() =>
                window.dispatchEvent(new CustomEvent("astro_open_drawer"))
              }
              aria-label="Open Menu"
              className="relative w-9 h-9 rounded-full bg-[#EFE3D3] border border-[#DECBB3] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <User className="w-5 h-5 text-[#5A3E2B]" />
              <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#FBF6EE] border border-[#DECBB3] flex items-center justify-center">
                <Menu className="w-2.5 h-2.5 text-[#3B2618]" />
              </span>
            </button>
            <h1 className="text-base font-extrabold text-[#3B2618] truncate">
              AstroRemedy
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/bookings"
              className="h-8 px-3 rounded-full bg-[#FBF6EE] hover:bg-[#EFE3D3] border border-[#EAB308] flex items-center gap-1.5 text-xs font-bold text-[#3B2618] shadow-2xs"
            >
              <History className="w-3.5 h-3.5 text-[#9A5B25]" />
              <span>Orders</span>
            </Link>

            <button
              type="button"
              onClick={() => setIsSearchActive(!isSearchActive)}
              aria-label="Search Remedies"
              className="w-8 h-8 rounded-full hover:bg-[#EFE3D3] flex items-center justify-center text-[#3B2618] cursor-pointer"
            >
              {isSearchActive ? (
                <X className="w-5 h-5" />
              ) : (
                <Search className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-4 pt-3 space-y-4">
        {/* Desktop Header Row */}
        <div className="hidden md:flex items-center justify-between py-2 border-b border-[#DECBB3]">
          <div>
            <h1 className="text-2xl font-extrabold text-[#3B2618]">
              AstroRemedy &amp; Sacred Pooja
            </h1>
            <p className="text-xs text-[#7A5E4B]">
              Authentic Vedic Poojas, Muhurtam Pooja, Gemstones &amp; All Cosmic
              Tools
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/bookings"
              className="px-4 py-2 rounded-full bg-[#FBF6EE] hover:bg-[#EFE3D3] border border-[#EAB308] flex items-center gap-1.5 text-xs font-bold text-[#3B2618]"
            >
              <History className="w-4 h-4 text-[#9A5B25]" />
              <span>Orders &amp; Bookings</span>
            </Link>
            <button
              type="button"
              onClick={() => setIsSearchActive(!isSearchActive)}
              className="p-2 rounded-full bg-[#FBF6EE] border border-[#DECBB3] hover:bg-[#EFE3D3] text-[#3B2618] cursor-pointer"
            >
              {isSearchActive ? (
                <X className="w-4 h-4" />
              ) : (
                <Search className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Collapsible Search Bar */}
        {isSearchActive && (
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Muhurtam Pooja, Kundli, Gemstones, Palm Reading..."
              className="w-full px-4 py-2.5 bg-[#FBF6EE] border border-[#DECBB3] rounded-full text-xs sm:text-sm text-[#3B2618] focus:outline-none focus:border-[#9A5B25] shadow-2xs"
            />
          </div>
        )}

        {/* 1. Expert Remedy Consultation Banner (Creamish Brown matching reference) */}
        <section className="rounded-2xl bg-gradient-to-r from-[#EFE3D3] via-[#FBF6EE] to-[#E5CEB2] border border-[#DECBB3] p-4 shadow-xs flex items-center justify-between gap-3 overflow-hidden relative">
          <div className="flex-1 space-y-2 z-10">
            <h2 className="text-sm sm:text-base font-extrabold text-[#3B2618] leading-snug">
              Find your perfect Gemstone &amp; Pooja with Expert Guidance
            </h2>
            <p className="text-[11px] sm:text-xs text-[#5A3E2B] font-medium">
              Get clarity on doshas &amp; muhurtham before you book, starting at
              ₹199/-
            </p>
            <Link
              href="/astrologers?channel=chat"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#3B2618] hover:bg-[#4A2C18] text-[#FBF6EE] text-[11px] font-bold shadow-xs transition-colors"
            >
              <ArrowRight className="w-3.5 h-3.5 text-[#F7C93E]" />
              <span>Book your Remedy Consultation now</span>
            </Link>
          </div>

          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden border-2 border-[#F7C93E] bg-[#EFE3D3] shrink-0 shadow-xs">
            <img
              src="/images/pandit_astrotime_2.jpg"
              alt="Verified AstroTime Pandit"
              className="w-full h-full object-cover object-top"
            />
          </div>
        </section>

        {/* 2. 4-Column Highlight Stats Strip */}
        <section className="rounded-2xl bg-[#FBF6EE] border-2 border-[#F7C93E] py-2.5 px-2 shadow-2xs grid grid-cols-4 divide-x divide-[#DECBB3] text-center">
          <div>
            <div className="text-xs sm:text-sm font-extrabold text-[#9A5B25]">
              4,62,893
            </div>
            <div className="text-[9px] font-bold text-[#7A5E4B] tracking-wider uppercase mt-0.5">
              ORDERS
            </div>
          </div>
          <div>
            <div className="text-xs sm:text-sm font-extrabold text-[#9A5B25] flex items-center justify-center gap-0.5">
              <span>4.8</span>
              <Star className="w-3 h-3 fill-[#F7C93E] text-[#EAB308]" />
            </div>
            <div className="text-[9px] font-bold text-[#7A5E4B] tracking-wider uppercase mt-0.5">
              RATING
            </div>
          </div>
          <div>
            <div className="text-xs sm:text-sm font-extrabold text-[#9A5B25]">
              50+
            </div>
            <div className="text-[9px] font-bold text-[#7A5E4B] tracking-wider uppercase mt-0.5">
              PANDITS
            </div>
          </div>
          <div>
            <div className="text-xs sm:text-sm font-extrabold text-[#9A5B25]">
              24×7
            </div>
            <div className="text-[9px] font-bold text-[#7A5E4B] tracking-wider uppercase mt-0.5">
              IN SESSION
            </div>
          </div>
        </section>

        {/* 3. AstroTime Store Strip */}
        <section className="-mx-4 px-4 py-3.5 bg-[#EFE3D3]/85 border-y border-[#DECBB3] space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-extrabold text-[#3B2618]">
              AstroTime Store
            </h2>
            <Link
              href="/shop"
              className="text-xs font-bold text-[#9A5B25] underline underline-offset-2"
            >
              Visit Store
            </Link>
          </div>

          <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
            {storeQuickTiles.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="w-[82px] shrink-0 flex flex-col items-center text-center gap-1.5 group"
              >
                <div className="w-20 h-20 rounded-2xl bg-[#FBF6EE] border border-[#DECBB3] shadow-2xs overflow-hidden p-1 group-active:scale-95 transition-transform">
                  <img
                    src={item.image}
                    alt={item.label}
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

        {/* 4. 2-Column Visual Feature Grid (All Website Features + New Muhurtam Pooja) */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-extrabold text-[#3B2618]">
              Remedies &amp; Vedic Services
            </h2>
            <span className="text-[11px] font-bold text-[#9A5B25]">
              Tap any service
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {filteredFeatures.map((card) => {
              const cardContent = (
                <div className="relative h-36 sm:h-40 rounded-2xl overflow-hidden border border-[#DECBB3] shadow-sm group cursor-pointer bg-[#3B2618]">
                  <img
                    src={card.image}
                    alt={card.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#24160C]/90 via-[#24160C]/35 to-transparent" />

                  {card.ribbon && (
                    <span className="absolute top-2.5 left-0 px-2.5 py-0.5 bg-[#B91C1C] text-white text-[9px] font-extrabold tracking-wider uppercase rounded-r-full shadow-xs">
                      {card.ribbon}
                    </span>
                  )}

                  <div className="absolute bottom-2.5 left-2.5 right-2.5 text-center">
                    <h3 className="text-sm font-extrabold text-white leading-tight drop-shadow-xs">
                      {card.title}
                    </h3>
                    <p className="text-[10px] font-medium text-[#FEF08A] mt-0.5 truncate">
                      {card.subtitle}
                    </p>
                  </div>
                </div>
              );

              if (card.action === "muhurtham_pooja") {
                return (
                  <button
                    key={card.key}
                    type="button"
                    onClick={() => openMuhurtamPoojaModal()}
                    className="text-left w-full"
                  >
                    {cardContent}
                  </button>
                );
              }

              if (card.action === "scroll_pooja") {
                return (
                  <button
                    key={card.key}
                    type="button"
                    onClick={() => {
                      setSelectedCategory("All");
                      document
                        .getElementById("pooja-catalog")
                        ?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className="text-left w-full"
                  >
                    {cardContent}
                  </button>
                );
              }

              return (
                <Link key={card.key} href={card.href || "/pooja"}>
                  {cardContent}
                </Link>
              );
            })}
          </div>
        </section>

        {/* 5. Top Selling Products Strip (Matching reference bottom strip) */}
        <section className="-mx-4 px-4 py-4 bg-[#EFE3D3]/80 border-y border-[#DECBB3] space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-extrabold text-[#3B2618]">
              Top Selling Products
            </h2>
            <Link
              href="/shop"
              className="text-xs font-bold text-[#9A5B25] hover:underline"
            >
              View All
            </Link>
          </div>

          <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
            {topProducts.slice(0, 6).map((prod) => (
              <Link
                key={prod.id}
                href={`/shop?category=${encodeURIComponent(
                  (prod as any).category || "Gemstones"
                )}`}
                className="w-[108px] shrink-0 flex flex-col items-center text-center gap-1.5 group"
              >
                <div className="w-[104px] h-[104px] rounded-2xl bg-[#FBF6EE] border border-[#DECBB3] shadow-xs overflow-hidden p-1 relative">
                  <img
                    src={prod.image_url || "/images/pandit_astrotime_1.jpg"}
                    alt={prod.name}
                    className="w-full h-full object-cover rounded-xl group-hover:scale-105 transition-transform"
                  />
                  <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-[#3B2618]/85 text-[#F7C93E] text-[9px] font-extrabold">
                    ₹{Number(prod.price || 999).toFixed(0)}
                  </span>
                </div>
                <span className="text-[11px] font-bold text-[#3B2618] leading-tight line-clamp-2">
                  {prod.name}
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* 6. Full Interactive Vedic Pooja & Muhurtam Pooja Catalog */}
        <section id="pooja-catalog" className="pt-2 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-[#3B2618]">
                Book Vedic &amp; Muhurtam Pooja
              </h2>
              <p className="text-[11px] text-[#7A5E4B]">
                Select any ritual or book with an auspicious Shubh Muhurtham
              </p>
            </div>
            <button
              type="button"
              onClick={() => openMuhurtamPoojaModal()}
              className="px-3 py-1.5 rounded-xl bg-[#3B2618] hover:bg-[#4A2C18] text-[#F7C93E] text-[11px] font-extrabold shrink-0 cursor-pointer"
            >
              + Muhurtam Pooja
            </button>
          </div>

          {/* Category Filter Chips */}
          <div className="flex items-center gap-2 overflow-x-auto py-1 no-scrollbar">
            {categories.map((cat) => {
              const isSelected = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold border transition-all whitespace-nowrap cursor-pointer ${
                    isSelected
                      ? "bg-[#F7C93E] border-[#EAB308] text-[#3B2618] shadow-2xs"
                      : "bg-[#FBF6EE] border-[#DECBB3] text-[#7A5E4B] hover:bg-[#EFE3D3]"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {/* Pooja Cards List */}
          {isLoading ? (
            <div className="py-16 flex flex-col items-center justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-[#9A5B25]" />
              <span className="text-xs text-[#7A5E4B] mt-2">
                Loading Vedic rituals...
              </span>
            </div>
          ) : filteredPoojas.length === 0 ? (
            <div className="py-12 text-center space-y-2 bg-[#FBF6EE] rounded-2xl border border-[#DECBB3]">
              <Sparkles className="w-10 h-10 text-[#9A5B25]/40 mx-auto" />
              <h3 className="text-sm font-bold text-[#3B2618]">
                No rituals found
              </h3>
              <p className="text-xs text-[#7A5E4B]">
                Try adjusting your search query or filter category.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredPoojas.map((pooja) => (
                <div
                  key={pooja.id}
                  className="bg-[#FBF6EE] rounded-2xl border border-[#DECBB3] p-4 shadow-2xs hover:shadow-xs transition-all space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-12 h-12 rounded-xl bg-[#FEF08A] border border-[#F7C93E] flex items-center justify-center text-2xl text-[#4A2C18] flex-shrink-0">
                      ॐ
                    </div>

                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm sm:text-base font-bold text-[#3B2618] truncate">
                        {pooja.name}
                      </h3>
                      <p className="text-xs text-[#7A5E4B] line-clamp-2 mt-0.5 leading-relaxed">
                        {pooja.description}
                      </p>
                      <div className="flex items-center gap-3 text-[11px] text-[#9C806C] mt-1.5">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-[#9A5B25]" />
                          {pooja.duration_minutes || 60} mins
                        </span>
                        <span>•</span>
                        <span>Verified Vedic Pandit</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#DECBB3]/60">
                    <div>
                      <span className="text-[10px] text-[#7A5E4B] block">
                        Dakshina
                      </span>
                      <span className="text-base font-bold text-[#3B2618]">
                        ₹{Number(pooja.price || 1100).toFixed(0)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openMuhurtamPoojaModal(pooja)}
                        className="px-3.5 py-2 rounded-xl bg-[#EFE3D3] hover:bg-[#EAD9C3] border border-[#DECBB3] text-[#3B2618] font-bold text-xs transition-all cursor-pointer"
                      >
                        With Muhurtam
                      </button>
                      <button
                        type="button"
                        onClick={() => openRegularPoojaModal(pooja)}
                        className="px-4 py-2 rounded-xl bg-[#F7C93E] hover:bg-[#FACC15] border border-[#EAB308] text-[#3B2618] font-extrabold text-xs shadow-2xs transition-all cursor-pointer"
                      >
                        Book Pooja
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Booking + Muhurtam Pooja Dialog Modal */}
        {bookingModalPooja && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
            <div className="bg-[#FBF6EE] rounded-3xl p-5 max-w-md w-full shadow-2xl border border-[#DECBB3] space-y-4 max-h-[88vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-[#DECBB3]/60 pb-2.5">
                <div className="min-w-0 pr-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#9A5B25]">
                    {isMuhurtamMode
                      ? "Muhurtam Pooja Reservation"
                      : "Vedic Pooja Reservation"}
                  </span>
                  <h3 className="text-base font-extrabold text-[#3B2618] truncate">
                    {bookingModalPooja.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setBookingModalPooja(null)}
                  className="p-1.5 rounded-full hover:bg-[#EFE3D3] cursor-pointer"
                >
                  <X className="w-5 h-5 text-[#5A3E2B]" />
                </button>
              </div>

              {bookingSuccess ? (
                <div className="py-8 text-center space-y-2.5">
                  <CheckCircle className="w-12 h-12 text-[#16A34A] mx-auto" />
                  <p className="text-sm font-extrabold text-[#166534]">
                    {bookingSuccess}
                  </p>
                </div>
              ) : (
                <form onSubmit={handleBookSubmit} className="space-y-3 text-xs">
                  {/* Toggle Muhurtam Pooja Mode */}
                  <div className="p-3 rounded-2xl bg-[#EFE3D3] border border-[#DECBB3] flex items-center justify-between gap-2">
                    <div>
                      <span className="font-extrabold text-[#3B2618] block">
                        Perform during Shubh Muhurtham?
                      </span>
                      <span className="text-[11px] text-[#7A5E4B]">
                        Select which Muhurtham &amp; lock auspicious timings
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={isMuhurtamMode}
                      onChange={(e) => setIsMuhurtamMode(e.target.checked)}
                      className="w-4 h-4 accent-[#9A5B25] cursor-pointer"
                    />
                  </div>

                  {/* Select Pooja Ritual if opened via Muhurtam Pooja */}
                  <div>
                    <label className="block font-bold text-[#3B2618] mb-1">
                      Select Sacred Pooja
                    </label>
                    <select
                      value={bookingModalPooja.id}
                      onChange={(e) => {
                        const found = poojaOnlyList.find(
                          (p) => p.id === e.target.value
                        );
                        if (found) setBookingModalPooja(found);
                      }}
                      className="w-full px-3 py-2 bg-[#F5ECE0] border border-[#DECBB3] rounded-xl font-semibold text-[#3B2618] focus:outline-none focus:border-[#9A5B25]"
                    >
                      {poojaOnlyList.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} (₹{Number(p.price || 1100).toFixed(0)})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Which Muhurtham Selector */}
                  {isMuhurtamMode && (
                    <div className="space-y-2">
                      <label className="block font-bold text-[#3B2618]">
                        Which Muhurtham?
                      </label>
                      <select
                        value={selectedMuhurtham}
                        onChange={(e) => setSelectedMuhurtham(e.target.value)}
                        className="w-full px-3 py-2 bg-[#F5ECE0] border border-[#DECBB3] rounded-xl font-semibold text-[#3B2618] focus:outline-none focus:border-[#9A5B25]"
                      >
                        {MUHURTHAM_OPTIONS.map((m) => (
                          <option key={m.id} value={m.title}>
                            {m.icon} {m.title} — {m.subtitle}
                          </option>
                        ))}
                      </select>

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <div className="p-2.5 rounded-xl bg-[#DCFCE7] border border-emerald-200">
                          <span className="text-[9px] font-extrabold uppercase text-[#166534] block">
                            Shubh Muhurtham
                          </span>
                          <span className="text-[11px] font-bold text-[#15803D]">
                            {loadingMuhurat
                              ? "Calculating..."
                              : muhuratWindow.abhijit}
                          </span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[#FEE2E2] border border-red-200">
                          <span className="text-[9px] font-extrabold uppercase text-[#991B1B] block">
                            Rahu Kaal (Avoid)
                          </span>
                          <span className="text-[11px] font-bold text-[#B91C1C]">
                            {loadingMuhurat ? "Calculating..." : muhuratWindow.rahu}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block font-bold text-[#3B2618] mb-1">
                      Preferred Date
                    </label>
                    <input
                      type="date"
                      value={preferredDate}
                      onChange={(e) => setPreferredDate(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-[#F5ECE0] border border-[#DECBB3] rounded-xl focus:outline-none focus:border-[#9A5B25]"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-[#3B2618] mb-1">
                      Gotra
                    </label>
                    <input
                      type="text"
                      value={gotra}
                      onChange={(e) => setGotra(e.target.value)}
                      placeholder="e.g., Kashyapa, Bharadwaj"
                      className="w-full px-3 py-2 bg-[#F5ECE0] border border-[#DECBB3] rounded-xl focus:outline-none focus:border-[#9A5B25]"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-[#3B2618] mb-1">
                      Sankalp / Intention
                    </label>
                    <textarea
                      rows={2}
                      value={sankalp}
                      onChange={(e) => setSankalp(e.target.value)}
                      placeholder="Prayers for family health, Griha Shanti, career progress..."
                      className="w-full px-3 py-2 bg-[#F5ECE0] border border-[#DECBB3] rounded-xl focus:outline-none focus:border-[#9A5B25] resize-none"
                    />
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={isBooking}
                      className="w-full py-2.5 rounded-xl bg-[#F7C93E] hover:bg-[#FACC15] border border-[#EAB308] text-[#3B2618] font-extrabold text-xs shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {isBooking ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Reserving Pooja...</span>
                        </>
                      ) : (
                        <span>
                          Confirm {isMuhurtamMode ? "Muhurtam Pooja" : "Pooja"}{" "}
                          (₹{Number(bookingModalPooja.price || 1100).toFixed(0)})
                        </span>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
