"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { SUPPORTED_LANGUAGES } from "@/lib/i18n";
import { walletService } from "@/services/wallet";
import { deriveNameFromEmail } from "@/lib/types";
import WalletModal from "./WalletModal";
import DownloadAppModal from "./DownloadAppModal";
import {
  Menu,
  X,
  Bell,
  User,
  ArrowLeft,
  ChevronRight,
  ShieldCheck,
  Wallet,
  Smartphone,
  Check,
  Globe,
} from "lucide-react";

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuth();
  const { lang, setLang, t } = useLanguage();
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [walletOpen, setWalletOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);

  useEffect(() => {
    if (user) {
      walletService
        .getWallet()
        .then((w) => {
          if (w?.balance !== undefined) setWalletBalance(Number(w.balance));
        })
        .catch(() => {});
    }
    const handleWalletUpdate = (e: Event) => {
      const custom = e as CustomEvent<{ balance: number }>;
      if (typeof custom.detail?.balance === "number") {
        setWalletBalance(custom.detail.balance);
      }
    };
    window.addEventListener("astro_wallet_updated", handleWalletUpdate);
    const handleOpenDrawer = () => setDrawerOpen(true);
    window.addEventListener("astro_open_drawer", handleOpenDrawer);
    return () => {
      window.removeEventListener("astro_wallet_updated", handleWalletUpdate);
      window.removeEventListener("astro_open_drawer", handleOpenDrawer);
    };
  }, [user]);

  // Completely hide customer header ONLY on /admin* and /astrologer* portals (not /astrologers)
  if (
    pathname === "/admin" ||
    pathname?.startsWith("/admin/") ||
    pathname === "/astrologer" ||
    pathname?.startsWith("/astrologer/")
  ) {
    return null;
  }

  const isHome = pathname === "/";
  const firstName =
    (
      user?.fullName ||
      (user as any)?.full_name ||
      (user?.email ? deriveNameFromEmail(user.email) : "Seeker")
    )
      .trim()
      .split(/\s+/)[0] || "Seeker";

  const drawerMenuItems = [
    { label: t("nav.horoscope_matching"), icon: "💑", href: "/horoscope-matching" },
    { label: t("nav.pooja"), icon: "🕉️", href: "/pooja" },
    { label: t("nav.shop"), icon: "💎", href: "/shop" },
    { label: t("nav.astrologers"), icon: "💬", href: "/astrologers?channel=chat" },
    { label: t("nav.horoscope"), icon: "☀️", href: "/#horoscope" },
    { label: "Palm Reading", icon: "✋", href: "/palm-reading" },
    { label: t("nav.kundli"), icon: "⭐", href: "/kundli" },
    { label: t("nav.muhurtham"), icon: "📅", href: "/muhurat" },
    { label: "My Sessions", icon: "📜", href: "/history" },
    { label: "Help & Support", icon: "🎧", href: "/support" },
    { label: t("nav.settings"), icon: "⚙️", href: "/settings" },
    { label: "Become an Astrologer", icon: "✨", href: "/astrologer/register" },
    { label: "Astrologer Portal", icon: "🔮", href: "/astrologer/login" },
  ];

  const desktopNavLinks = [
    { label: t("nav.chat_short"), href: "/astrologers?channel=chat" },
    { label: "Call", href: "/astrologers?channel=call" },
    { label: t("nav.horoscope_matching"), href: "/horoscope-matching" },
    { label: t("nav.shop"), href: "/shop" },
    { label: t("nav.horoscope"), href: "/#horoscope" },
    { label: t("nav.kundli"), href: "/kundli" },
    { label: t("nav.muhurtham"), href: "/muhurat" },
    { label: t("nav.pooja"), href: "/pooja" },
  ];

  return (
    <>
      {/* Unified Mobile Top Navbar (< 768px): Same across all customer pages */}
      <header className="sticky top-0 z-40 bg-[#FBF6EE]/95 backdrop-blur-md border-b border-[#DECBB3]/70 md:hidden">
          <div className="px-2.5 h-16 flex items-center justify-between gap-1">
            {/* Left: Profile + Menu Badge + Greeting */}
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open Menu"
                className="relative w-10 h-10 rounded-full bg-[#EFE3D3] border border-[#DECBB3] flex items-center justify-center shrink-0 cursor-pointer shadow-2xs"
              >
                <User className="w-5 h-5 text-[#5A3E2B]" />
                <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#FBF6EE] border border-[#DECBB3] flex items-center justify-center shadow-2xs">
                  <Menu className="w-2.5 h-2.5 text-[#3B2618]" />
                </span>
              </button>
              <span className="text-sm font-extrabold text-[#3B2618] truncate max-w-[82px]">
                Hi {firstName}
              </span>
            </div>

            {/* Right: Download App, Add Cash +, Language Selector, Help & Support */}
            <div className="flex items-center gap-1.5 shrink-0 relative">
              <button
                type="button"
                onClick={() => setDownloadOpen(true)}
                aria-label={t("nav.download_app")}
                title={t("nav.download_app")}
                className="h-9 px-2 rounded-xl bg-[#3B2618] hover:bg-[#5A3A22] text-[#F7C93E] border border-[#2A1B10] flex items-center gap-1 text-[11px] font-extrabold cursor-pointer transition-colors shadow-2xs whitespace-nowrap"
              >
                <Smartphone className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xs:inline">App</span>
              </button>

              <button
                type="button"
                onClick={() => setWalletOpen(true)}
                className="h-9 px-2.5 rounded-full bg-[#F7C93E] hover:bg-[#FACC15] border-2 border-[#EAB308] flex items-center gap-1 text-xs font-extrabold text-[#3B2618] cursor-pointer transition-colors shadow-2xs whitespace-nowrap"
                title={`Wallet Balance: ₹${walletBalance.toFixed(0)}`}
              >
                <Wallet className="w-3.5 h-3.5 text-[#3B2618] shrink-0" />
                <span>{t("nav.add_cash")}</span>
                <span className="w-4 h-4 rounded-full bg-[#3B2618] text-[#F7C93E] flex items-center justify-center text-xs font-extrabold leading-none shrink-0">
                  +
                </span>
              </button>

              <button
                type="button"
                onClick={() => setLangMenuOpen((v) => !v)}
                aria-label={t("nav.change_language")}
                title={t("nav.change_language")}
                className="w-9 h-9 rounded-xl bg-[#F7C93E] hover:bg-[#FACC15] border-2 border-[#EAB308] flex items-center justify-center text-[#3B2618] cursor-pointer transition-colors shadow-2xs shrink-0"
              >
                {/* Stacked A / अ with curved swap arrows matching reference */}
                <svg
                  viewBox="0 0 28 28"
                  className="w-7 h-7"
                  fill="none"
                  aria-hidden="true"
                >
                  <text
                    x="3.5"
                    y="13"
                    fill="#3B2618"
                    fontSize="10.5"
                    fontWeight="800"
                    fontFamily="system-ui, sans-serif"
                  >
                    A
                  </text>
                  <text
                    x="13"
                    y="23.5"
                    fill="#3B2618"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="system-ui, sans-serif"
                  >
                    अ
                  </text>
                  <path
                    d="M14.5 7.5c3.5 0 5.5 1.8 6 5"
                    stroke="#3B2618"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M19 11.2l1.6 1.6 1.4-1.8"
                    stroke="#3B2618"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M11.5 21.5c-3.5 0-5.5-1.8-6-5"
                    stroke="#3B2618"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M4 17.8l1.4-1.8 1.6 1.6"
                    stroke="#3B2618"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>

              {/* Help & Support Agent Circle -> opens /support */}
              <Link
                href="/support"
                aria-label="Help & Support"
                title="24x7 Help & Support"
                className="w-11 h-11 rounded-full overflow-hidden border border-[#DECBB3] bg-[#FEF08A] flex items-center justify-center shrink-0 shadow-2xs hover:brightness-95 transition-all"
              >
                <svg
                  viewBox="0 0 36 36"
                  className="w-10 h-10"
                  aria-hidden="true"
                >
                  <circle cx="18" cy="18" r="18" fill="#FEF08A" />
                  {/* Blue collar shirt */}
                  <path
                    d="M8.5 34c1.2-5.4 4.8-8 9.5-8s8.3 2.6 9.5 8H8.5Z"
                    fill="#2563EB"
                  />
                  <path d="M15 26l3 3.5L21 26" fill="#F8FAFC" />
                  {/* Neck & Face */}
                  <rect x="16" y="21.5" width="4" height="4.5" rx="1.5" fill="#F1C29B" />
                  <circle cx="18" cy="16.5" r="5.6" fill="#F5CBA7" />
                  {/* Hair */}
                  <path
                    d="M12.2 15.5c.2-3.6 2.6-5.8 5.8-5.8s5.6 2.2 5.8 5.8c-.9-1.8-2.4-2.6-5.8-2.6s-4.9.8-5.8 2.6Z"
                    fill="#3B2618"
                  />
                  {/* Eyes & smile */}
                  <circle cx="16" cy="16.4" r="0.7" fill="#3B2618" />
                  <circle cx="20" cy="16.4" r="0.7" fill="#3B2618" />
                  <path
                    d="M16.4 19c.9.8 2.3.8 3.2 0"
                    stroke="#9A5B25"
                    strokeWidth="1"
                    strokeLinecap="round"
                    fill="none"
                  />
                  {/* Headset headband, earcups & mic */}
                  <path
                    d="M11.6 16.5a6.4 6.4 0 0 1 12.8 0"
                    stroke="#1E3A8A"
                    strokeWidth="1.8"
                    fill="none"
                  />
                  <rect x="10.4" y="15" width="2.2" height="4.4" rx="1" fill="#1E3A8A" />
                  <rect x="23.4" y="15" width="2.2" height="4.4" rx="1" fill="#1E3A8A" />
                  <path
                    d="M24 19.2c-.3 1.4-1.5 2-3.3 2"
                    stroke="#1E3A8A"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <circle cx="20.4" cy="21.2" r="0.9" fill="#1E3A8A" />
                </svg>
              </Link>
            </div>
          </div>
        </header>

      {/* Responsive Header: Desktop & Tablet Creamish Brown AstroTime Navigation */}
      <header className="hidden md:block sticky top-0 z-40 bg-[#FBF6EE]/95 backdrop-blur-md border-b-2 border-[#DECBB3] shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Left: Menu / Back + Logo + Brand */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {isHome ? (
              <button
                onClick={() => setDrawerOpen(true)}
                className="lg:hidden p-1.5 -ml-1.5 rounded-full hover:bg-[#EFE3D3] text-[#3B2618] transition-colors cursor-pointer"
                aria-label="Open Menu"
                title="Menu Drawer"
              >
                <Menu className="w-6 h-6 text-[#3B2618]" />
              </button>
            ) : (
              <button
                onClick={() => router.back()}
                className="p-1.5 -ml-1.5 rounded-full hover:bg-[#EFE3D3] text-[#3B2618] transition-colors cursor-pointer"
                aria-label="Go Back"
                title="Go Back"
              >
                <ArrowLeft className="w-6 h-6 text-[#3B2618]" />
              </button>
            )}

            <Link href="/" className="flex items-center gap-2.5 select-none group">
              <div className="w-10 h-10 rounded-full overflow-hidden shadow-xs border-2 border-[#EAB308] flex-shrink-0 bg-[#FFE814] flex items-center justify-center">
                <img
                  src="/images/app_logo.png"
                  alt="AstroTime Logo"
                  className="w-full h-full object-cover scale-105"
                />
              </div>
              <div className="flex flex-col leading-tight">
                <span className="text-lg font-extrabold text-[#3B2618] tracking-tight">
                  Astro<span className="text-[#9A5B25]">Time</span>
                </span>
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#7A5E4B] -mt-0.5">
                  Vedic Wisdom
                </span>
              </div>
            </Link>
          </div>

          {/* Center (Desktop / Laptop): Pill Navigation Bar */}
          <nav className="hidden lg:flex items-center gap-1 bg-[#EFE3D3] border border-[#DECBB3] rounded-full px-1.5 py-1">
            {desktopNavLinks.map((link) => {
              const active = pathname === link.href;
              return (
                <Link
                  key={link.label}
                  href={link.href}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                    active
                      ? "bg-[#F7C93E] text-[#3B2618] shadow-2xs"
                      : "text-[#5A3E2B] hover:text-[#3B2618] hover:bg-[#FBF6EE]/70"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          {/* Right: Download App + Language + Wallet + Notifications + Profile */}
          <div className="flex items-center gap-2 sm:gap-2.5 relative">
            {/* Prominent Download App Button */}
            <button
              type="button"
              onClick={() => setDownloadOpen(true)}
              className="h-9 sm:h-10 px-3 rounded-full bg-[#3B2618] hover:bg-[#5A3A22] border border-[#2A1B10] flex items-center gap-1.5 text-xs font-extrabold text-[#F7C93E] transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
              title={t("nav.download_app")}
            >
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              <span>{t("nav.download_app")}</span>
            </button>

            {/* Operational Language Button & Dropdown: A/आ */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setLangMenuOpen((v) => !v)}
                className="h-9 sm:h-10 px-2.5 rounded-full bg-[#EFE3D3] border border-[#DECBB3] flex items-center justify-center gap-1 text-[12px] font-bold text-[#3B2618] hover:bg-[#EAD9C3] transition-colors cursor-pointer shadow-2xs"
                title={t("nav.change_language")}
                aria-label={t("nav.change_language")}
              >
                <Globe className="w-3.5 h-3.5 text-[#9A5B25]" />
                <span>A/आ</span>
              </button>
              {langMenuOpen && (
                <div className="absolute right-0 mt-2 w-44 rounded-2xl bg-[#FBF6EE] border border-[#DECBB3] shadow-xl py-1.5 z-50">
                  {SUPPORTED_LANGUAGES.map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => {
                        setLang(item.code);
                        setLangMenuOpen(false);
                      }}
                      className={`w-full px-3.5 py-2 text-left text-xs font-bold flex items-center justify-between hover:bg-[#EFE3D3] cursor-pointer ${
                        lang === item.code ? "text-[#9A5B25] bg-[#FEF3C7]/60" : "text-[#3B2618]"
                      }`}
                    >
                      <span>{item.nativeLabel}</span>
                      {lang === item.code && <Check className="w-3.5 h-3.5 text-[#9A5B25]" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Wallet Pill Button: ₹balance */}
            <button
              onClick={() => setWalletOpen(true)}
              className="h-9 sm:h-10 px-3 sm:px-4 rounded-full bg-[#F7C93E] hover:bg-[#FACC15] border border-[#EAB308] flex items-center justify-center gap-1 text-xs font-bold text-[#3B2618] transition-colors cursor-pointer shadow-2xs"
            >
              <span>₹{walletBalance.toFixed(0)}</span>
              <span className="text-[11px] text-[#4A2C18] font-extrabold hover:underline ml-0.5 hidden sm:inline">
                + Add
              </span>
            </button>

            {/* Notification Bell Button */}
            <Link
              href="/notifications"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#EFE3D3] border border-[#DECBB3] hover:bg-[#EAD9C3] flex items-center justify-center text-[#3B2618] transition-colors shadow-2xs relative"
              title="Notifications"
            >
              <Bell className="w-4 h-4 sm:w-5 sm:h-5 text-[#3B2618]" />
            </Link>

            {/* Profile / Login Button */}
            {user ? (
              <Link
                href="/profile"
                className="h-9 sm:h-10 px-2.5 sm:px-3.5 rounded-full bg-[#EFE3D3] border border-[#DECBB3] hover:bg-[#EAD9C3] flex items-center gap-1.5 text-[#3B2618] text-xs font-bold transition-colors shadow-2xs"
                title="Profile"
              >
                <User className="w-4 h-4 text-[#3B2618]" />
                <span className="hidden sm:inline max-w-[100px] truncate">
                  {user.fullName || (user as any).full_name || (user.email ? deriveNameFromEmail(user.email) : "Profile")}
                </span>
              </Link>
            ) : (
              <div className="flex items-center gap-1.5">
                <Link
                  href="/login"
                  className="h-9 sm:h-10 px-3 sm:px-3.5 rounded-full bg-[#EFE3D3] hover:bg-[#EAD9C3] border border-[#DECBB3] flex items-center gap-1.5 text-[#3B2618] text-xs font-bold transition-colors shadow-2xs"
                  title="Log In"
                >
                  <User className="w-4 h-4 text-[#3B2618]" />
                  <span>Log In</span>
                </Link>
                <Link
                  href="/register"
                  className="hidden sm:flex h-9 sm:h-10 px-3.5 sm:px-4 rounded-full bg-[#F7C93E] hover:bg-[#FACC15] border border-[#DECBB3] items-center gap-1.5 text-[#3B2618] text-xs font-bold transition-colors shadow-2xs"
                  title="Sign Up"
                >
                  <span>Sign Up</span>
                </Link>
              </div>
            )}

            {/* Desktop More Menu (Drawer trigger on desktop) */}
            <button
              onClick={() => setDrawerOpen(true)}
              className="hidden lg:flex p-2 rounded-full hover:bg-[#EFE3D3] text-[#7A5E4B] hover:text-[#3B2618] transition-colors cursor-pointer"
              title="All Categories & Menu"
            >
              <Menu className="w-5 h-5 text-[#3B2618]" />
            </button>
          </div>
        </div>
      </header>

      {/* 1:1 HomeDrawerSheet matching HomeScreen.kt line 1572-1750 */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity animate-in fade-in"
            onClick={() => setDrawerOpen(false)}
          />

          {/* Drawer Sheet (300px width) */}
          <div className="relative w-[300px] max-w-[85vw] bg-[#FBF6EE] h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-left duration-250">
            {/* Drawer Header */}
            <div className="p-4 flex items-center justify-between border-b border-[#DECBB3]/60">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full overflow-hidden border border-amber-300 bg-[#FFE814] flex items-center justify-center shadow-2xs">
                  <img
                    src="/images/app_logo.png"
                    alt="AstroTime Logo"
                    className="w-full h-full object-cover scale-110"
                  />
                </div>
                <div className="flex flex-col leading-tight">
                  <span className="text-base font-bold text-[#3B2618]">AstroTime</span>
                  <span className="text-[11px] font-medium text-[#3B2618]/70 -mt-0.5">
                    ఆస్ట్రోటైమ్
                  </span>
                </div>
              </div>

              <button
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-full hover:bg-[#EAD9C3] text-[#7A5E4B] hover:text-[#3B2618] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Profile Card or Sign In Button (HomeScreen.kt line 1633-1708) */}
            <div className="p-4 border-b border-[#DECBB3]/40">
              {user ? (
                <div
                  onClick={() => {
                    setDrawerOpen(false);
                    router.push("/profile");
                  }}
                  className="w-full p-3 rounded-2xl bg-[#EAD9C3] border border-[#FDE047] flex items-center justify-between cursor-pointer hover:bg-[#FEF08A] transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-full bg-[#D97706] text-white flex items-center justify-center font-bold text-sm">
                      {((user.fullName || (user as any).full_name || (user.email ? deriveNameFromEmail(user.email) : "U")).slice(0, 2)).toUpperCase()}
                    </div>
                    <div className="flex flex-col text-left">
                      <span className="text-xs font-bold text-[#3B2618]">
                        {user.fullName || (user as any).full_name || (user.email ? deriveNameFromEmail(user.email) : "User")}
                      </span>
                      <span className="text-[10px] text-[#5C3A21]">
                        {user.phone || user.email || "+91 8886782434"}
                      </span>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-lg bg-[#FDE047] text-[10px] font-bold text-[#3B2618]">
                    Edit
                  </span>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href="/login"
                    onClick={() => setDrawerOpen(false)}
                    className="block py-2.5 px-3 rounded-full bg-[#EFE3D3] hover:bg-[#EAD9C3] border border-[#DECBB3] text-center text-xs font-bold text-[#3B2618] shadow-2xs transition-colors"
                  >
                    Log In
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setDrawerOpen(false)}
                    className="block py-2.5 px-3 rounded-full bg-[#FDE047] hover:bg-[#FACC15] text-center text-xs font-bold text-[#3B2618] shadow-2xs transition-colors"
                  >
                    Sign Up
                  </Link>
                </div>
              )}
            </div>

            {/* Menu Items (HomeScreen.kt line 1713-1750) */}
            <div className="flex-1 overflow-y-auto py-2">
              {drawerMenuItems.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center justify-between px-6 py-3.5 hover:bg-[#EFE3D3] transition-colors group cursor-pointer"
                >
                  <div className="flex items-center gap-3.5">
                    <span className="text-lg select-none">{item.icon}</span>
                    <span className="text-sm font-semibold text-[#3B2618] group-hover:text-[#9A5B25] transition-colors">
                      {item.label}
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#9C806C] group-hover:text-[#9A5B25] transition-colors" />
                </Link>
              ))}

              {/* Admin Portal link if user is admin */}
              {user && ["admin", "super_admin"].includes(user.role) && (
                <Link
                  href="/admin"
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center justify-between px-6 py-3.5 mt-2 bg-purple-50 hover:bg-purple-100 transition-colors group cursor-pointer border-t border-purple-200"
                >
                  <div className="flex items-center gap-3.5">
                    <ShieldCheck className="w-5 h-5 text-purple-700" />
                    <span className="text-sm font-bold text-purple-900">
                      Admin Portal
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-purple-700" />
                </Link>
              )}
            </div>

            {/* Drawer Footer */}
            <div className="p-4 border-t border-[#DECBB3]/60 text-center">
              <p className="text-[11px] text-[#7A5E4B]">
                100% Verified Vedic Guidance & Consultations
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Language Picker Sheet */}
      {langMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/40 flex items-end"
          onClick={() => setLangMenuOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-3xl bg-[#FBF6EE] border-t-2 border-[#DECBB3] p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#3B2618]">{t("nav.change_language")}</h3>
              <button type="button" onClick={() => setLangMenuOpen(false)} className="p-1.5 rounded-full hover:bg-[#EFE3D3]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {SUPPORTED_LANGUAGES.map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => {
                    setLang(item.code);
                    setLangMenuOpen(false);
                  }}
                  className={`px-4 py-3 rounded-2xl border text-sm font-bold flex items-center justify-between cursor-pointer ${
                    lang === item.code
                      ? "bg-[#F7C93E] border-[#EAB308] text-[#3B2618]"
                      : "bg-[#EFE3D3] border-[#DECBB3] text-[#3B2618]"
                  }`}
                >
                  <span>{item.nativeLabel}</span>
                  {lang === item.code && <Check className="w-4 h-4" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Wallet Modal */}
      {walletOpen && (
        <WalletModal
          currentBalance={walletBalance}
          onClose={() => setWalletOpen(false)}
          onSuccess={(newBal) => setWalletBalance(newBal)}
        />
      )}

      {/* Download App Modal */}
      <DownloadAppModal open={downloadOpen} onClose={() => setDownloadOpen(false)} />
    </>
  );
}
