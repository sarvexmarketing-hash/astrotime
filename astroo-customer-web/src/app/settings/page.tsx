"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { SUPPORTED_LANGUAGES } from "@/lib/i18n";
import {
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  Calendar,
  Moon,
  Globe,
  Bell,
  FileText,
  Shield,
  X,
} from "lucide-react";

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
        checked ? "bg-[#F7C93E] border border-[#EAB308]" : "bg-[#DECBB3]"
      }`}
    >
      <span
        className={`block w-5 h-5 rounded-full bg-[#FBF6EE] shadow-xs transition-transform ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const { logout } = useAuth();
  const { lang, setLang, t } = useLanguage();

  const [astroStoreChat, setAstroStoreChat] = useState(true);
  const [liveEvents, setLiveEvents] = useState(true);
  const [darkMode, setDarkMode] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      // fallback
    }
    router.push("/login");
  };

  const handleDeleteAccount = async () => {
    try {
      if (typeof window !== "undefined") {
        localStorage.removeItem("astrotime_customer_standalone_v1");
      }
      await logout();
    } catch {
      // ignore
    }
    setDeleteConfirmOpen(false);
    router.push("/");
  };

  return (
    <div className="min-h-screen bg-[#F5ECE0] text-[#3B2618] pb-12">
      <div className="max-w-lg mx-auto px-4 pt-3 space-y-5">
        {/* Sub-page Back Bar below Unified Global Navbar */}
        <div className="flex items-center gap-2 pb-1 border-b border-[#DECBB3]/60">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="Go Back"
            className="p-1.5 -ml-1.5 rounded-full hover:bg-[#EFE3D3] text-[#3B2618] cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="text-lg font-extrabold text-[#3B2618]">{t("settings.title")}</h1>
        </div>
        {/* 1. Chat & Live Events Toggles */}
        <section className="rounded-2xl bg-[#FBF6EE] border border-[#DECBB3] divide-y divide-[#DECBB3]/60 shadow-2xs overflow-hidden">
          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <span className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-[#EFE3D3] border border-[#DECBB3] flex items-center justify-center text-[#5A3E2B]">
                <MessageSquare className="w-4 h-4" />
              </span>
              <span className="text-sm font-semibold text-[#3B2618]">
                AstroStore Chat
              </span>
            </span>
            <ToggleSwitch
              checked={astroStoreChat}
              onChange={() => setAstroStoreChat(!astroStoreChat)}
              label="Toggle AstroStore Chat"
            />
          </div>

          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <span className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-[#EFE3D3] border border-[#DECBB3] flex items-center justify-center text-[#5A3E2B]">
                <Calendar className="w-4 h-4" />
              </span>
              <span className="text-sm font-semibold text-[#3B2618]">
                Live Events
              </span>
            </span>
            <ToggleSwitch
              checked={liveEvents}
              onChange={() => setLiveEvents(!liveEvents)}
              label="Toggle Live Events"
            />
          </div>
        </section>

        {/* 2. PREFERENCES */}
        <section className="space-y-2">
          <h2 className="text-xs font-bold text-[#7A5E4B] tracking-widest uppercase px-1">
            {t("settings.preferences")}
          </h2>
          <div className="rounded-2xl bg-[#FBF6EE] border border-[#DECBB3] divide-y divide-[#DECBB3]/60 shadow-2xs overflow-hidden">
            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <span className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-full bg-[#EFE3D3] border border-[#DECBB3] flex items-center justify-center text-[#5A3E2B]">
                  <Moon className="w-4 h-4" />
                </span>
                <span className="text-sm font-semibold text-[#3B2618]">
                  {t("settings.dark_mode")}
                </span>
              </span>
              <ToggleSwitch
                checked={darkMode}
                onChange={() => setDarkMode(!darkMode)}
                label="Toggle Dark Mode"
              />
            </div>

            <div className="px-4 py-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-[#EFE3D3] border border-[#DECBB3] flex items-center justify-center text-[#5A3E2B]">
                    <Globe className="w-4 h-4" />
                  </span>
                  <span className="text-sm font-semibold text-[#3B2618]">
                    {t("settings.language")}
                  </span>
                </span>
                <span className="text-xs font-bold text-[#9A5B25]">
                  {SUPPORTED_LANGUAGES.find((l) => l.code === lang)?.nativeLabel || "English"}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                {SUPPORTED_LANGUAGES.map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setLang(item.code)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      lang === item.code
                        ? "bg-[#F7C93E] border-[#EAB308] text-[#3B2618]"
                        : "bg-[#EFE3D3]/70 border-[#DECBB3] text-[#5A3E2B] hover:bg-[#EFE3D3]"
                    }`}
                  >
                    {item.nativeLabel}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 3. ACCOUNT */}
        <section className="space-y-2">
          <h2 className="text-xs font-bold text-[#7A5E4B] tracking-widest uppercase px-1">
            ACCOUNT
          </h2>
          <div className="rounded-2xl bg-[#FBF6EE] border border-[#DECBB3] shadow-2xs overflow-hidden">
            <Link
              href="/notifications"
              className="px-4 py-3.5 flex items-center justify-between hover:bg-[#EFE3D3]/50 transition-colors"
            >
              <span className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-full bg-[#EFE3D3] border border-[#DECBB3] flex items-center justify-center text-[#5A3E2B]">
                  <Bell className="w-4 h-4" />
                </span>
                <span className="text-sm font-semibold text-[#3B2618]">
                  Notifications
                </span>
              </span>
              <ChevronRight className="w-4 h-4 text-[#7A5E4B]" />
            </Link>
          </div>
        </section>

        {/* 4. LEGAL */}
        <section className="space-y-2">
          <h2 className="text-xs font-bold text-[#7A5E4B] tracking-widest uppercase px-1">
            LEGAL
          </h2>
          <div className="rounded-2xl bg-[#FBF6EE] border border-[#DECBB3] divide-y divide-[#DECBB3]/60 shadow-2xs overflow-hidden">
            <button
              type="button"
              onClick={() => setTermsOpen(true)}
              className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-[#EFE3D3]/50 cursor-pointer transition-colors"
            >
              <span className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-full bg-[#EFE3D3] border border-[#DECBB3] flex items-center justify-center text-[#5A3E2B]">
                  <FileText className="w-4 h-4" />
                </span>
                <span className="text-sm font-semibold text-[#3B2618]">
                  Terms and Conditions
                </span>
              </span>
              <ChevronRight className="w-4 h-4 text-[#7A5E4B]" />
            </button>

            <Link
              href="/privacy"
              className="px-4 py-3.5 flex items-center justify-between hover:bg-[#EFE3D3]/50 transition-colors"
            >
              <span className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-full bg-[#EFE3D3] border border-[#DECBB3] flex items-center justify-center text-[#5A3E2B]">
                  <Shield className="w-4 h-4" />
                </span>
                <span className="text-sm font-semibold text-[#3B2618]">
                  Privacy Policy
                </span>
              </span>
              <ChevronRight className="w-4 h-4 text-[#7A5E4B]" />
            </Link>
          </div>
        </section>

        {/* 5. Logout & Delete Account */}
        <section className="pt-2 space-y-4 text-center">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-3.5 rounded-2xl bg-[#FBF6EE] hover:bg-[#EFE3D3] border border-[#DECBB3] text-sm font-extrabold text-[#3B2618] shadow-2xs cursor-pointer transition-colors"
          >
            Logout
          </button>

          <button
            type="button"
            onClick={() => setDeleteConfirmOpen(true)}
            className="text-sm font-bold text-[#DC2626] hover:underline cursor-pointer"
          >
            Delete my account
          </button>
        </section>
      </div>

      {/* Terms Modal */}
      {termsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-[#FBF6EE] rounded-3xl max-w-md w-full p-5 space-y-3 shadow-2xl border border-[#DECBB3]">
            <div className="flex items-center justify-between border-b border-[#DECBB3]/60 pb-2">
              <h3 className="text-sm font-extrabold text-[#3B2618]">
                Terms &amp; Conditions
              </h3>
              <button
                type="button"
                onClick={() => setTermsOpen(false)}
                className="p-1.5 rounded-full hover:bg-[#EFE3D3]"
              >
                <X className="w-4 h-4 text-[#3B2618]" />
              </button>
            </div>
            <p className="text-xs text-[#5A3E2B] leading-relaxed">
              Welcome to AstroTime. Consultations, Kundli analysis, Muhurtham
              timings, and Vedic Pooja services are provided for spiritual and
              traditional guidance. Wallet credits and bookings are managed
              directly within your AstroTime account.
            </p>
          </div>
        </div>
      )}

      {/* Delete Account Confirmation */}
      {deleteConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-[#FBF6EE] rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl border border-[#DECBB3]">
            <h3 className="text-base font-extrabold text-[#3B2618]">
              Delete Account Data?
            </h3>
            <p className="text-xs text-[#5A3E2B] leading-relaxed">
              This will clear your local AstroTime session data, wallet state,
              and saved consultations from this browser.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmOpen(false)}
                className="py-2.5 rounded-xl bg-[#EFE3D3] border border-[#DECBB3] text-xs font-bold text-[#3B2618] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                className="py-2.5 rounded-xl bg-[#DC2626] text-xs font-bold text-white cursor-pointer"
              >
                Delete Account
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
