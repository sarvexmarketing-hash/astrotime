"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { walletService } from "@/services/wallet";
import { deriveNameFromEmail } from "@/lib/types";
import WalletModal from "@/components/WalletModal";
import {
  ChevronLeft,
  ChevronRight,
  SquarePen,
  History,
  Wallet,
  Headset,
  Heart,
  Settings,
  User,
  Mail,
  MessageCircle,
  X,
} from "lucide-react";

export default function SupportPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [walletOpen, setWalletOpen] = useState(false);
  const [customerCareOpen, setCustomerCareOpen] = useState(false);

  useEffect(() => {
    walletService
      .getWallet()
      .then((w) => {
        if (w?.balance !== undefined) setWalletBalance(Number(w.balance));
      })
      .catch(() => {});

    const handleWalletUpdate = (e: Event) => {
      const custom = e as CustomEvent<{ balance: number }>;
      if (typeof custom.detail?.balance === "number") {
        setWalletBalance(custom.detail.balance);
      }
    };
    window.addEventListener("astro_wallet_updated", handleWalletUpdate);
    return () => {
      window.removeEventListener("astro_wallet_updated", handleWalletUpdate);
    };
  }, []);

  const displayName =
    user?.fullName ||
    (user as any)?.full_name ||
    (user?.email ? deriveNameFromEmail(user.email) : "Seeker");

  const maskedContact = (() => {
    const raw = user?.phone || user?.email || "+91 9876543210";
    if (raw.includes("@")) return raw;
    if (raw.length >= 6) {
      return `${raw.slice(0, 3)}xxxx${raw.slice(-3)}`;
    }
    return raw;
  })();

  return (
    <div className="min-h-screen bg-[#F5ECE0] text-[#3B2618] pb-12">
      {/* Top App Bar matching Image 1 */}
      <header className="sticky top-0 z-30 bg-[#FBF6EE]/95 backdrop-blur-md border-b border-[#DECBB3]/80">
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="Go Back"
            className="p-1.5 -ml-1.5 rounded-full hover:bg-[#EFE3D3] text-[#3B2618] cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <h1 className="text-lg font-extrabold text-[#3B2618]">
            Help &amp; Support
          </h1>
        </div>
      </header>

      <div className="max-w-lg mx-auto px-4 pt-4 space-y-4">
        {/* 1. User Profile + Wallet & Recharge Card */}
        <section className="rounded-3xl bg-[#FBF6EE] border border-[#DECBB3] shadow-xs overflow-hidden">
          <div className="p-4 flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-16 h-16 rounded-full bg-[#F7C93E] border-2 border-[#7A5E4B] flex items-center justify-center shrink-0 shadow-2xs">
                <User className="w-9 h-9 text-[#5A3E2B]" />
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-extrabold text-[#3B2618] truncate">
                  {displayName}
                </h2>
                <p className="text-xs font-medium text-[#7A5E4B] mt-0.5 truncate">
                  {maskedContact}
                </p>
              </div>
            </div>

            <Link
              href="/profile"
              aria-label="Edit Profile"
              className="w-9 h-9 rounded-full bg-[#EFE3D3] hover:bg-[#EAD9C3] border border-[#DECBB3] flex items-center justify-center text-[#5A3E2B] shrink-0"
            >
              <SquarePen className="w-4 h-4" />
            </Link>
          </div>

          <div className="bg-[#EFE3D3]/85 border-t border-[#DECBB3] px-4 py-3.5 flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-semibold text-[#7A5E4B] block">
                Wallet &amp; Recharge
              </span>
              <span className="text-xl font-extrabold text-[#3B2618]">
                ₹ {walletBalance.toFixed(0)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setWalletOpen(true)}
              className="px-5 py-2 rounded-full bg-[#F7C93E] hover:bg-[#FACC15] border border-[#EAB308] text-xs font-extrabold text-[#3B2618] shadow-2xs cursor-pointer transition-colors"
            >
              Recharge
            </button>
          </div>
        </section>

        {/* 2. Three Quick Cards: My Orders, My Wallet, Astrologer Assistant */}
        <section className="grid grid-cols-3 gap-2.5">
          <Link
            href="/bookings"
            className="rounded-2xl bg-[#FBF6EE] hover:bg-[#EFE3D3]/60 border border-[#DECBB3] p-3.5 shadow-2xs flex flex-col items-start gap-2.5 transition-colors"
          >
            <div className="w-9 h-9 rounded-full bg-[#FEF08A] border border-[#F7C93E] flex items-center justify-center text-[#3B2618]">
              <History className="w-4 h-4" />
            </div>
            <span className="text-xs font-bold text-[#3B2618] leading-snug">
              My Orders
            </span>
          </Link>

          <Link
            href="/wallet"
            className="rounded-2xl bg-[#FBF6EE] hover:bg-[#EFE3D3]/60 border border-[#DECBB3] p-3.5 shadow-2xs flex flex-col items-start gap-2.5 transition-colors"
          >
            <div className="w-9 h-9 rounded-full bg-[#FEF08A] border border-[#F7C93E] flex items-center justify-center text-[#3B2618]">
              <Wallet className="w-4 h-4" />
            </div>
            <span className="text-xs font-bold text-[#3B2618] leading-snug">
              My Wallet
            </span>
          </Link>

          <Link
            href="/astrologers?channel=chat"
            className="rounded-2xl bg-[#FBF6EE] hover:bg-[#EFE3D3]/60 border border-[#DECBB3] p-3.5 shadow-2xs flex flex-col items-start gap-2.5 transition-colors"
          >
            <div className="w-9 h-9 rounded-full bg-[#FEF08A] border border-[#F7C93E] flex items-center justify-center text-[#3B2618]">
              <Headset className="w-4 h-4" />
            </div>
            <span className="text-xs font-bold text-[#3B2618] leading-snug">
              Astrologer Assistant
            </span>
          </Link>
        </section>

        {/* 3. Customer Support Row */}
        <button
          type="button"
          onClick={() => setCustomerCareOpen(true)}
          className="w-full rounded-2xl bg-[#FBF6EE] hover:bg-[#EFE3D3]/60 border border-[#DECBB3] px-4 py-3.5 shadow-2xs flex items-center justify-between gap-3 cursor-pointer transition-colors"
        >
          <span className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-full bg-[#EFE3D3] border border-[#DECBB3] flex items-center justify-center text-[#5A3E2B]">
              <Headset className="w-4 h-4" />
            </span>
            <span className="text-sm font-bold text-[#3B2618]">
              Customer Support
            </span>
          </span>
          <ChevronRight className="w-4 h-4 text-[#7A5E4B]" />
        </button>

        {/* 4. Account & Settings (WITHOUT Manage My Privacy) */}
        <section className="pt-2 space-y-2.5">
          <h3 className="text-base font-extrabold text-[#3B2618] px-1">
            Account &amp; Settings
          </h3>

          <div className="rounded-2xl bg-[#FBF6EE] border border-[#DECBB3] divide-y divide-[#DECBB3]/60 shadow-2xs overflow-hidden">
            <Link
              href="/astrologers"
              className="px-4 py-3.5 flex items-center justify-between hover:bg-[#EFE3D3]/50 transition-colors"
            >
              <span className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-full bg-[#EFE3D3] border border-[#DECBB3] flex items-center justify-center text-[#5A3E2B]">
                  <Heart className="w-4 h-4" />
                </span>
                <span className="text-sm font-semibold text-[#3B2618]">
                  Favorite Astrologers
                </span>
              </span>
              <ChevronRight className="w-4 h-4 text-[#7A5E4B]" />
            </Link>

            <Link
              href="/settings"
              className="px-4 py-3.5 flex items-center justify-between hover:bg-[#EFE3D3]/50 transition-colors"
            >
              <span className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-full bg-[#EFE3D3] border border-[#DECBB3] flex items-center justify-center text-[#5A3E2B]">
                  <Settings className="w-4 h-4" />
                </span>
                <span className="text-sm font-semibold text-[#3B2618]">
                  Settings
                </span>
              </span>
              <ChevronRight className="w-4 h-4 text-[#7A5E4B]" />
            </Link>
          </div>
        </section>
      </div>

      {/* Wallet Recharge Modal */}
      {walletOpen && (
        <WalletModal
          currentBalance={walletBalance}
          onClose={() => setWalletOpen(false)}
          onSuccess={(newBal) => setWalletBalance(newBal)}
        />
      )}

      {/* Customer Support Dialog */}
      {customerCareOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-[#FBF6EE] rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl border border-[#DECBB3]">
            <div className="flex items-center justify-between border-b border-[#DECBB3]/60 pb-2.5">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-[#FEF08A] border border-[#EAB308] flex items-center justify-center">
                  <Headset className="w-4 h-4 text-[#3B2618]" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-[#3B2618]">
                    Customer Support
                  </h3>
                  <p className="text-[11px] text-[#7A5E4B]">
                    24×7 AstroTime Helpdesk
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCustomerCareOpen(false)}
                className="p-1.5 rounded-full hover:bg-[#EFE3D3] text-[#3B2618] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <Link
                href="/astrologers?channel=chat"
                onClick={() => setCustomerCareOpen(false)}
                className="flex items-center justify-between p-3 rounded-2xl bg-[#EFE3D3] hover:bg-[#EAD9C3] border border-[#DECBB3] font-bold text-[#3B2618]"
              >
                <span className="flex items-center gap-2.5">
                  <MessageCircle className="w-4 h-4 text-[#9A5B25]" />
                  <span>Live Consultation Support</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#7A5E4B]" />
              </Link>

              <a
                href="mailto:astrotime.official999@gmail.com"
                className="flex items-center justify-between p-3 rounded-2xl bg-[#F5ECE0] border border-[#DECBB3] font-semibold text-[#5A3E2B]"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Mail className="w-4 h-4 text-[#9A5B25] shrink-0" />
                  <span className="truncate">
                    astrotime.official999@gmail.com
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#7A5E4B] shrink-0" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
