"use client";

import React, { useEffect, useState, use } from "react";
import { useRouter } from "next/navigation";
import { astrologersService } from "@/services/astrologers";
import { walletService } from "@/services/wallet";
import { Astrologer } from "@/lib/types";
import FloatingWhatsAppButton from "@/components/FloatingWhatsAppButton";
import {
  ArrowLeft,
  Share2,
  Heart,
  Star,
  MessageCircle,
  Phone,
  Loader2,
  Shield,
} from "lucide-react";

export default function AstrologerProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const router = useRouter();
  const resolvedParams = use(params);
  const astrologerId = resolvedParams.id;

  const [astrologer, setAstrologer] = useState<Astrologer | null>(null);
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);

  // Insufficient Balance Dialog State
  const [showDialog, setShowDialog] = useState(false);
  const [requiredMinimum, setRequiredMinimum] = useState(0);
  const [pendingMode, setPendingMode] = useState<"chat" | "call">("chat");

  useEffect(() => {
    loadData();
  }, [astrologerId]);

  const loadData = async () => {
    try {
      setIsLoading(true);
      const [astro, w] = await Promise.all([
        astrologersService.getById(astrologerId),
        walletService.getWallet().catch(() => null),
      ]);
      setAstrologer(astro);
      if (w?.balance !== undefined) {
        setWalletBalance(Number(w.balance));
      }
    } catch (err) {
      console.error("Failed to load astrologer:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const astrologerName = astrologer?.display_name || "Astrologer";
  const chatPricePerMin = astrologer?.per_minute_rate || 25;
  const callPricePerMin = chatPricePerMin + 10;
  const experience = `${astrologer?.experience_years || 10} Years`;
  const rating = `${Number(astrologer?.rating || 5).toFixed(1)} ⭐`;
  const orders = `${astrologer?.total_consultations || 100}+`;
  const bio =
    astrologer?.bio ||
    "Expert Vedic Astrologer specializing in Kundli matching, horoscope reading, and spiritual guidance.";

  const handleStartConsultation = (mode: "chat" | "call") => {
    const rate = mode === "chat" ? chatPricePerMin : callPricePerMin;
    const minRequired = Math.max(100, rate * 5);

    if (walletBalance < minRequired) {
      setPendingMode(mode);
      setRequiredMinimum(minRequired);
      setShowDialog(true);
    } else {
      if (mode === "call") {
        router.push(`/call/${astrologerId}`);
      } else {
        router.push(`/chat/${astrologerId}`);
      }
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F5ECE0] flex flex-col items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#9A5B25]" />
        <span className="text-xs text-[#7A5E4B] mt-2">Loading profile...</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5ECE0] text-[#3B2618] pb-28">
      <div className="max-w-md sm:max-w-xl mx-auto px-4 py-3 space-y-6">
        {/* Top App Bar (AstrologerProfileScreen.kt line 99) */}
        <div className="flex items-center justify-between py-2">
          <button
            onClick={() => router.back()}
            className="p-2 -ml-2 rounded-full hover:bg-[#EFE3D3] text-[#3B2618] transition-colors"
          >
            <ArrowLeft className="w-6 h-6" />
          </button>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                if (navigator.share) {
                  navigator.share({
                    title: astrologerName,
                    url: window.location.href,
                  });
                }
              }}
              className="p-2 rounded-full hover:bg-[#EFE3D3] text-[#3B2618] transition-colors"
            >
              <Share2 className="w-5 h-5" />
            </button>
            <button className="p-2 rounded-full hover:bg-[#EFE3D3] text-[#3B2618] transition-colors">
              <Heart className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Profile Header (AstrologerProfileScreen.kt line 129) */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="w-28 h-28 rounded-full bg-[#EAD9C3] border-4 border-[#DECBB3] overflow-hidden flex items-center justify-center text-4xl font-bold text-[#854D1E] shadow-sm">
            {astrologer?.avatar_url ? (
              <img
                src={astrologer.avatar_url}
                alt={astrologerName}
                className="w-full h-full object-cover"
                onError={(e) => {
                  const target = e.currentTarget;
                  target.onerror = null;
                  target.style.display = 'none';
                  const fallback = target.parentElement?.querySelector('.astro-detail-fallback');
                  if (fallback) (fallback as HTMLElement).style.display = 'flex';
                }}
              />
            ) : null}
            <span
              className={`w-full h-full items-center justify-center font-bold text-4xl text-[#854D1E] astro-detail-fallback ${
                astrologer?.avatar_url ? 'hidden' : 'flex'
              }`}
            >
              {astrologerName.slice(0, 2).toUpperCase()}
            </span>
          </div>

          <div>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <h1 className="text-2xl font-bold text-[#3B2618]">{astrologerName}</h1>
              {astrologer?.is_busy ? (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold text-white bg-amber-600 flex items-center gap-1 shadow-xs">
                  <span className="h-2 w-2 rounded-full bg-[#FBF6EE] animate-pulse" />
                  {astrologer.active_consultation_type === 'chat' ? 'In Chat' : 'In Call'}
                </span>
              ) : astrologer?.is_online ? (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold text-white bg-emerald-600 flex items-center gap-1 shadow-xs">
                  <span className="h-2 w-2 rounded-full bg-[#FBF6EE] animate-pulse" />
                  Online
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold text-white bg-zinc-400">
                  Offline
                </span>
              )}
            </div>
            {astrologer?.is_busy && (
              <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-[#DECBB3] px-3 py-1 rounded-full mt-2 inline-block">
                Currently in another session • {astrologer.waiting_users_count || 0} waiting in queue
              </p>
            )}
            <p className="text-sm font-semibold text-[#9A5B25] mt-1">
              {astrologer?.specializations?.join(" • ") || "Vedic Astrology • Kundli • Prashna"}
            </p>
            <p className="text-xs text-[#7A5E4B] mt-1">
              {astrologer?.languages?.join(", ") || "English, Hindi, Sanskrit"}
            </p>
          </div>
        </div>

        {/* Stats Row (AstrologerProfileScreen.kt line 178) */}
        <div className="grid grid-cols-3 gap-2 py-3 px-4 bg-[#FBF6EE] rounded-2xl border border-[#DECBB3] text-center shadow-2xs">
          <div>
            <div className="text-base font-bold text-[#3B2618]">{experience}</div>
            <div className="text-[11px] text-[#7A5E4B] mt-0.5">Experience</div>
          </div>
          <div className="border-x border-[#DECBB3]/60">
            <div className="text-base font-bold text-[#3B2618]">{orders}</div>
            <div className="text-[11px] text-[#7A5E4B] mt-0.5">Consultations</div>
          </div>
          <div>
            <div className="text-base font-bold text-[#3B2618]">{rating}</div>
            <div className="text-[11px] text-[#7A5E4B] mt-0.5">Rating</div>
          </div>
        </div>

        {/* Pricing Cards (AstrologerProfileScreen.kt line 192) */}
        <div className="grid grid-cols-2 gap-3.5">
          <div className="p-4 bg-[#EFE3D3] rounded-2xl border border-[#FEF08A] text-center">
            <span className="text-xs text-[#7A5E4B] font-medium">Chat Consultation</span>
            <div className="text-xl font-bold text-[#9A5B25] mt-1">
              ₹{chatPricePerMin}/min
            </div>
          </div>

          <div className="p-4 bg-[#EFE3D3] rounded-2xl border border-[#FEF08A] text-center">
            <span className="text-xs text-[#7A5E4B] font-medium">Call Consultation</span>
            <div className="text-xl font-bold text-[#9A5B25] mt-1">
              ₹{callPricePerMin}/min
            </div>
          </div>
        </div>

        {/* About Section (AstrologerProfileScreen.kt line 238) */}
        <div className="bg-[#FBF6EE] rounded-2xl border border-[#DECBB3] p-5 shadow-2xs space-y-2">
          <h2 className="text-base font-bold text-[#3B2618]">About Me</h2>
          <p className="text-xs sm:text-sm text-[#5A3E2B] leading-relaxed whitespace-pre-line">
            {bio}
          </p>
          {(astrologer?.business_name || astrologer?.address || astrologer?.location) && (
            <div className="pt-2 border-t border-[#DECBB3]/60 text-xs text-[#7A5E4B] space-y-0.5">
              {astrologer.business_name && (
                <div>
                  <strong className="text-[#3B2618]">Practice / Shop: </strong>
                  {astrologer.business_name}
                </div>
              )}
              {(astrologer.address || astrologer.location) && (
                <div>
                  <strong className="text-[#3B2618]">Location: </strong>
                  {astrologer.address || astrologer.location}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Dynamic Vendor-Specific WhatsApp Button (hidden if unconfigured/invalid) */}
        <FloatingWhatsAppButton
          mode="vendor"
          whatsappNumber={astrologer?.whatsapp_number}
          vendorName={astrologerName}
        />

        {/* Bottom Fixed Action Bar (AstrologerProfileScreen.kt line 261) */}
        <div className="fixed bottom-0 left-0 right-0 z-40 bg-[#FBF6EE] border-t border-[#DECBB3] shadow-[0_-4px_16px_rgba(0,0,0,0.06)] p-3">
          <div className="max-w-md sm:max-w-xl mx-auto grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleStartConsultation("chat")}
              className={`py-3 px-4 rounded-xl border font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors shadow-2xs ${
                astrologer?.is_busy
                  ? "bg-purple-100 hover:bg-purple-200 text-purple-900 border-purple-300"
                  : "bg-[#EFE3D3] hover:bg-[#EAD9C3] border-[#DECBB3] text-[#3B2618]"
              }`}
            >
              <MessageCircle className="w-4 h-4 text-[#9A5B25]" />
              <span>{astrologer?.is_busy ? "Wait in Queue (Chat)" : `Start Chat (₹${chatPricePerMin}/m)`}</span>
            </button>

            <button
              type="button"
              onClick={() => handleStartConsultation("call")}
              className={`py-3 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors shadow-xs ${
                astrologer?.is_busy
                  ? "bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300"
                  : "bg-[#F7C93E] hover:bg-[#FACC15] text-[#3B2618]"
              }`}
            >
              <Phone className="w-4 h-4 text-[#3B2618]" />
              <span>{astrologer?.is_busy ? "Wait in Queue (Call)" : `Start Call (₹${callPricePerMin}/m)`}</span>
            </button>
          </div>
        </div>

        {/* Insufficient Balance Dialog */}
        {showDialog && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-2xs">
            <div className="bg-[#FBF6EE] rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-[#DECBB3] space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#FEF08A] text-[#4A2C18] flex items-center justify-center text-2xl font-bold mx-auto">
                ₹
              </div>

              <div className="text-center space-y-1">
                <h3 className="text-lg font-bold text-[#3B2618]">Insufficient Balance</h3>
                <p className="text-xs text-[#7A5E4B]">
                  You need a minimum balance of <strong>₹{requiredMinimum}</strong> to consult with{" "}
                  <strong>{astrologerName}</strong>.
                </p>
                <p className="text-xs font-semibold text-[#9A5B25] pt-1">
                  Current Balance: ₹{walletBalance.toFixed(2)}
                </p>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDialog(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold hover:bg-[#EFE3D3]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDialog(false);
                    router.push("/wallet");
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-[#F7C93E] hover:bg-[#FACC15] text-[#3B2618] text-xs font-bold shadow-xs"
                >
                  Recharge Wallet
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
