"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { walletService } from "@/services/wallet";
import { deriveNameFromEmail } from "@/lib/types";
import WalletModal from "./WalletModal";
import {
  Menu,
  X,
  Bell,
  User,
  ArrowLeft,
  ChevronRight,
  ShieldCheck,
  Wallet,
  Headphones,
  Mail,
  MessageCircle,
} from "lucide-react";

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuth();
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [walletOpen, setWalletOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);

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

  // Completely hide customer header on /admin and /astrologer routes
  if (pathname?.startsWith("/admin") || pathname?.startsWith("/astrologer")) {
    return null;
  }

  const isHome = pathname === "/";
  const isCustomMobileHeader = isHome || pathname === "/pooja";
  const firstName =
    (
      user?.fullName ||
      (user as any)?.full_name ||
      (user?.email ? deriveNameFromEmail(user.email) : "Seeker")
    )
      .trim()
      .split(/\s+/)[0] || "Seeker";

  const drawerMenuItems = [
    { label: "Book a Pooja", icon: "🕉️", href: "/pooja" },
    { label: "Astro Shop & Gems", icon: "💎", href: "/shop" },
    { label: "Consultations", icon: "💬", href: "/astrologers?channel=chat" },
    { label: "Horoscope", icon: "☀️", href: "/#horoscope" },
    { label: "Palm Reading", icon: "✋", href: "/palm-reading" },
    { label: "Free Services", icon: "⭐", href: "/kundli" },
    { label: "Calculators", icon: "🧮", href: "/kundli" },
    { label: "Panchang", icon: "📅", href: "/muhurat" },
    { label: "My Sessions", icon: "📜", href: "/history" },
    { label: "Become an Astrologer", icon: "✨", href: "/astrologer/register" },
    { label: "Astrologer Portal", icon: "🔮", href: "/astrologer/login" },
  ];

  const desktopNavLinks = [
    { label: "Chat", href: "/astrologers?channel=chat" },
    { label: "Call", href: "/astrologers?channel=call" },
    { label: "Palm Reading", href: "/palm-reading" },
    { label: "Shop", href: "/shop" },
    { label: "Horoscope", href: "/#horoscope" },
    { label: "Kundli", href: "/kundli" },
    { label: "Muhurat", href: "/muhurat" },
    { label: "Pooja", href: "/pooja" },
  ];

  return (
    <>
      {/* Phone Home Top Bar (< 768px on Home): Creamish Brown matching mobile reference */}
      {isHome && (
        <header className="sticky top-0 z-40 bg-[#FBF6EE]/95 backdrop-blur-md border-b border-[#DECBB3]/70 md:hidden">
          <div className="px-4 h-14 flex items-center justify-between gap-2">
            {/* Left: Profile + Menu Badge + Greeting */}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open Menu"
                className="relative w-9 h-9 rounded-full bg-[#EFE3D3] border border-[#DECBB3] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <User className="w-5 h-5 text-[#5A3E2B]" />
                <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#FBF6EE] border border-[#DECBB3] flex items-center justify-center">
                  <Menu className="w-2.5 h-2.5 text-[#3B2618]" />
                </span>
              </button>
              <span className="text-sm font-extrabold text-[#3B2618] truncate">
                Hi {firstName}
              </span>
            </div>

            {/* Right: Add Cash +, Language A⇄अ, Help & Support */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setWalletOpen(true)}
                className="h-8 px-2.5 rounded-full bg-[#FBF6EE] hover:bg-[#EFE3D3] border border-[#3B2618]/40 flex items-center gap-1.5 text-[11px] font-bold text-[#3B2618] cursor-pointer transition-colors"
                title={`Wallet Balance: ₹${walletBalance.toFixed(0)}`}
              >
                <Wallet className="w-3.5 h-3.5 text-[#3B2618]" />
                <span>Add Cash</span>
                <span className="w-4 h-4 rounded-full bg-[#3B2618] text-[#FBF6EE] flex items-center justify-center text-xs font-extrabold leading-none">
                  +
                </span>
              </button>

              <button
                type="button"
                aria-label="Change Language"
                title="Change Language (EN / HI)"
                className="w-8 h-8 rounded-full hover:bg-[#EFE3D3] flex items-center justify-center text-[#3B2618] cursor-pointer transition-colors"
              >
                {/* Stacked A / अ with curved swap arrows matching reference */}
                <svg
                  viewBox="0 0 28 28"
                  className="w-6 h-6"
                  fill="none"
                  aria-hidden="true"
                >
                  <text
                    x="4"
                    y="13"
                    fill="#3B2618"
                    fontSize="10"
                    fontWeight="800"
                    fontFamily="system-ui, sans-serif"
                  >
                    A
                  </text>
                  <text
                    x="13"
                    y="23"
                    fill="#3B2618"
                    fontSize="10.5"
                    fontWeight="700"
                    fontFamily="system-ui, sans-serif"
                  >
                    अ
                  </text>
                  <path
                    d="M14.5 7.5c3.5 0 5.5 1.8 6 5"
                    stroke="#3B2618"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                  <path
                    d="M19 11.2l1.6 1.6 1.4-1.8"
                    stroke="#3B2618"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M11.5 21.5c-3.5 0-5.5-1.8-6-5"
                    stroke="#3B2618"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                  <path
                    d="M4 17.8l1.4-1.8 1.6 1.6"
                    stroke="#3B2618"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>

              {/* Help & Support Agent Circle (replaces AstroTime logo on mobile home top bar) */}
              <button
                type="button"
                onClick={() => setSupportOpen(true)}
                aria-label="Help & Support"
                title="24x7 Help & Support"
                className="w-9 h-9 rounded-full overflow-hidden border border-[#DECBB3] bg-[#FEF08A] flex items-center justify-center shrink-0 shadow-2xs cursor-pointer hover:brightness-95 transition-all"
              >
                <svg
                  viewBox="0 0 36 36"
                  className="w-8 h-8"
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
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Responsive Header: Desktop & Inner Pages Creamish Brown AstroTime Navigation */}
      <header
        className={`${
          isCustomMobileHeader ? "hidden md:block" : "block"
        } sticky top-0 z-40 bg-[#FBF6EE]/95 backdrop-blur-md border-b-2 border-[#DECBB3] shadow-xs`}
      >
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

          {/* Right: Language + Wallet + Notifications + Profile */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Language Button: A/आ */}
            <button
              type="button"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#EFE3D3] border border-[#DECBB3] flex items-center justify-center text-[12px] font-bold text-[#3B2618] hover:bg-[#EAD9C3] transition-colors cursor-pointer shadow-2xs"
              title="Change Language"
            >
              A/आ
            </button>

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
              <Link
                href="/login"
                className="h-9 sm:h-10 px-3.5 sm:px-4 rounded-full bg-[#F7C93E] hover:bg-[#FACC15] border border-[#DECBB3] flex items-center gap-1.5 text-[#3B2618] text-xs font-bold transition-colors shadow-2xs"
                title="Sign In"
              >
                <User className="w-4 h-4 text-[#3B2618]" />
                <span className="hidden sm:inline">Sign In</span>
              </Link>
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
                <Link
                  href="/login"
                  onClick={() => setDrawerOpen(false)}
                  className="block w-full py-2.5 px-4 rounded-full bg-[#FDE047] hover:bg-[#FACC15] text-center text-xs font-bold text-[#3B2618] shadow-2xs transition-colors"
                >
                  Sign In / Profile
                </Link>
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

      {/* Wallet Modal */}
      {walletOpen && (
        <WalletModal
          currentBalance={walletBalance}
          onClose={() => setWalletOpen(false)}
          onSuccess={(newBal) => setWalletBalance(newBal)}
        />
      )}

      {/* Help & Support Modal */}
      {supportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-[#FBF6EE] rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl border border-[#DECBB3]">
            <div className="flex items-center justify-between border-b border-[#DECBB3]/60 pb-2.5">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-[#FEF08A] border border-[#EAB308] flex items-center justify-center">
                  <Headphones className="w-4 h-4 text-[#3B2618]" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-[#3B2618]">
                    24×7 Help &amp; Support
                  </h3>
                  <p className="text-[11px] text-[#7A5E4B]">
                    AstroTime Seeker Care
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSupportOpen(false)}
                className="p-1.5 rounded-full hover:bg-[#EFE3D3] text-[#3B2618] cursor-pointer"
                aria-label="Close Support"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <Link
                href="/astrologers?channel=chat"
                onClick={() => setSupportOpen(false)}
                className="flex items-center justify-between p-3 rounded-2xl bg-[#EFE3D3] hover:bg-[#EAD9C3] border border-[#DECBB3] font-bold text-[#3B2618]"
              >
                <span className="flex items-center gap-2.5">
                  <MessageCircle className="w-4 h-4 text-[#9A5B25]" />
                  <span>Chat with AstroTime Guide</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#7A5E4B]" />
              </Link>

              <Link
                href="/bookings"
                onClick={() => setSupportOpen(false)}
                className="flex items-center justify-between p-3 rounded-2xl bg-[#EFE3D3] hover:bg-[#EAD9C3] border border-[#DECBB3] font-bold text-[#3B2618]"
              >
                <span className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-[#9A5B25]" />
                  <span>Orders, Pooja &amp; Session Help</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#7A5E4B]" />
              </Link>

              <a
                href="mailto:astrotime.official999@gmail.com"
                className="flex items-center justify-between p-3 rounded-2xl bg-[#F5ECE0] border border-[#DECBB3] font-semibold text-[#5A3E2B]"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Mail className="w-4 h-4 text-[#9A5B25] shrink-0" />
                  <span className="truncate">astrotime.official999@gmail.com</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#7A5E4B] shrink-0" />
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
