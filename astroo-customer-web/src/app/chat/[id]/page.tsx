"use client";

import React, { useEffect, useState, useRef, use } from "react";
import { useRouter } from "next/navigation";
import { astrologersService } from "@/services/astrologers";
import { consultationsService } from "@/services/consultations";
import { useSocket } from "@/context/SocketContext";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { api } from "@/lib/api-client";
import { walletService } from "@/services/wallet";
import WalletModal from "@/components/WalletModal";
import { Astrologer, Consultation } from "@/lib/types";
import {
  ArrowLeft,
  Phone,
  Send,
  Loader2,
  AlertCircle,
  Clock,
  ArrowDown,
  Camera,
  Image as ImageIcon,
  X,
  ZoomIn,
} from "lucide-react";

interface LocalChatMessage {
  id: string;
  text: string;
  mediaUrl?: string;
  messageType?: string;
  isFromUser: boolean;
  timestamp: string;
  status: "SENDING" | "SENT" | "FAILED";
  isSystem?: boolean;
}

export default function ChatScreenPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const router = useRouter();
  const resolvedParams = use(params);
  const astrologerId = resolvedParams.id;

  const { user } = useAuth();
  const { socket, isConnected } = useSocket();
  const { t } = useLanguage();

  const [astrologer, setAstrologer] = useState<Astrologer | null>(null);
  const [consultation, setConsultation] = useState<Consultation | null>(null);
  const [paidPricing, setPaidPricing] = useState<{ amount: number; billing_unit: string; enabled: boolean }>({
    amount: 1,
    billing_unit: "per_message",
    enabled: true,
  });
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [walletOpen, setWalletOpen] = useState(false);
  const [paymentBanner, setPaymentBanner] = useState<string | null>(null);
  const [messages, setMessages] = useState<LocalChatMessage[]>([]);
  const [messageText, setMessageText] = useState("");
  const [pendingPhoto, setPendingPhoto] = useState<string | null>(null);
  const [selectedImageModal, setSelectedImageModal] = useState<string | null>(null);
  const [sessionDuration, setSessionDuration] = useState(0);
  const [hasAstrologerJoined, setHasAstrologerJoined] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);

  const ratePerMin = astrologer?.per_minute_rate || 25;
  const astrologerName = astrologer?.display_name || "Astrologer";

  // Session Duration Timer (CRITICAL: runs ONLY when astrologer has joined the consultation)
  useEffect(() => {
    if (consultation?.id && consultation?.state === "ACTIVE" && hasAstrologerJoined) {
      const timer = setInterval(() => {
        setSessionDuration((prev) => prev + 1);
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [consultation?.id, consultation?.state, hasAstrologerJoined]);

  useEffect(() => {
    initializeChat();
  }, [astrologerId]);

  const initializeChat = async () => {
    try {
      setIsLoading(true);
      setError(null);

      // 1. Fetch Astrologer, Paid Chat Pricing, & Wallet Balance
      const [astro, cfgRes, wData] = await Promise.all([
        astrologersService.getById(astrologerId),
        api.get("/platform/public-config").catch(() => null),
        walletService.getWallet().catch(() => null),
      ]);
      setAstrologer(astro);
      if (cfgRes?.data?.paid_chat_pricing) {
        setPaidPricing(cfgRes.data.paid_chat_pricing);
      }
      if (wData?.balance !== undefined) {
        setWalletBalance(Number(wData.balance));
      }

      // Self-consultation client-side guard
      if (user && user.id === astrologerId) {
        setError("Cannot initiate consultation with yourself");
        setIsLoading(false);
        return;
      }

      // 2. Request / Start Consultation
      const cons = await consultationsService.request({
        astrologer_id: astrologerId,
        type: "chat",
      });
      setConsultation(cons);

      const isJoined = Boolean(cons?.astrologer_joined_at);
      setHasAstrologerJoined(isJoined);
      if (isJoined && cons.astrologer_joined_at) {
        const elapsed = Math.max(0, Math.floor((Date.now() - new Date(cons.astrologer_joined_at).getTime()) / 1000));
        setSessionDuration(elapsed);
      } else {
        setSessionDuration(0);
      }

      // 3. Load Chat History if exists
      if (cons.id) {
        const history = await consultationsService.getMessages(cons.id);
        const deduplicatedRaw: any[] = [];
        for (const m of history || []) {
          const mAny = m as any;
          const isDup = deduplicatedRaw.some((existing) => {
            const exAny = existing as any;
            if (existing.id && m.id && existing.id === m.id) return true;
            if (exAny._id && mAny._id && exAny._id === mAny._id) return true;
            if (
              (existing.senderId || exAny.sender_id) === (m.senderId || mAny.sender_id) &&
              (existing.content || existing.text) === (m.content || m.text)
            ) {
              const diff = Math.abs(
                new Date(existing.createdAt || exAny.created_at || Date.now()).getTime() -
                new Date(m.createdAt || mAny.created_at || Date.now()).getTime()
              );
              if (diff < 3000) return true;
            }
            return false;
          });
          if (!isDup) deduplicatedRaw.push(m);
        }

        const mapped: LocalChatMessage[] = deduplicatedRaw.map((m: any) => {
          const senderId = m.senderId || m.sender_id || m.sender;
          const isAstrologerSender =
            (cons?.astrologer_id && senderId === cons.astrologer_id) ||
            m.senderRole === "astrologer" ||
            m.sender === "astrologer";
          const isFromMe =
            !isAstrologerSender &&
            Boolean(
              (user?.id && senderId === user.id) ||
              (cons?.user_id && senderId === cons.user_id) ||
              m.senderRole === "customer" ||
              m.sender === "customer"
            );
          return {
            id: m.id || m._id || String(Date.now()),
            text: m.content || m.text || "",
            mediaUrl: m.mediaUrl || m.media_url,
            messageType: m.messageType || m.message_type || (m.mediaUrl || m.media_url ? "image" : "text"),
            isFromUser: isFromMe,
            timestamp: m.createdAt || m.timestamp || new Date().toISOString(),
            status: "SENT",
          };
        });
        setMessages(mapped);
      }
    } catch (err: any) {
      if (err.message?.includes("consultation with yourself")) {
        console.warn("Self-consultation guard:", err.message);
      } else {
        console.error("Chat init error:", err);
      }
      setError(err.message || "Failed to establish consultation chat.");
    } finally {
      setIsLoading(false);
    }
  };

  // Socket.IO message listening (ChatScreen.kt line 200)
  useEffect(() => {
    if (!socket || !consultation?.id) return;

    const joinRoom = () => {
      socket.emit("join_consultation", { consultationId: consultation.id });
    };
    joinRoom();
    socket.on("connect", joinRoom);

    const handleNewMessage = (payload: any) => {
      if (payload.text?.startsWith("STATUS:") || payload.sender === "system") {
        const isEnd = payload.text.includes("ended") || payload.text.includes("left");
        const statusText = isEnd
          ? `${astrologerName} left the consultation. Consultation ended.`
          : `${astrologerName} joined the consultation`;

        setMessages((prev) => [
          ...prev,
          {
            id: payload.id || `sys_${Date.now()}`,
            text: statusText,
            isFromUser: false,
            timestamp: new Date().toISOString(),
            status: "SENT",
            isSystem: true,
          },
        ]);
        return;
      }

      const senderId = payload.senderId || payload.sender_id || payload.sender;
      const isAstrologerSender =
        (consultation?.astrologer_id && senderId === consultation.astrologer_id) ||
        payload.senderRole === "astrologer" ||
        payload.sender === "astrologer";
      const isFromMe =
        !isAstrologerSender &&
        Boolean(
          (user?.id && senderId === user.id) ||
          (consultation?.user_id && senderId === consultation.user_id) ||
          payload.senderRole === "customer" ||
          payload.sender === "customer"
        );

      setMessages((prev) => {
        const payloadId = payload.id || payload._id;
        if (payloadId && prev.some((m) => m.id === payloadId)) {
          return prev;
        }
        if (isFromMe) {
          const optIndex = prev.findIndex(
            (m) =>
              (m.status === "SENDING" || m.id === payloadId || m.id?.startsWith("client_")) &&
              m.text === (payload.text || payload.content)
          );
          if (optIndex !== -1) {
            const next = [...prev];
            next[optIndex] = {
              ...next[optIndex],
              id: payloadId || next[optIndex].id,
              status: "SENT",
              timestamp: payload.timestamp || payload.createdAt || next[optIndex].timestamp,
            };
            return next;
          }
        }

        // Deduplicate against recent message from same participant
        const isDup = prev.some((m) => {
          if (
            m.isFromUser === isFromMe &&
            m.text?.trim() === (payload.text || payload.content)?.trim() &&
            (m.mediaUrl || '') === (payload.mediaUrl || payload.media_url || '')
          ) {
            const diff = Math.abs(
              new Date(m.timestamp || Date.now()).getTime() -
              new Date(payload.timestamp || payload.createdAt || Date.now()).getTime()
            );
            if (diff < 4000) return true;
          }
          return false;
        });
        if (isDup) return prev;

        return [
          ...prev,
          {
            id: payloadId || `msg_${Date.now()}`,
            text: payload.text || payload.content || (payload.mediaUrl || payload.media_url ? "📷 Palm Photo" : ""),
            mediaUrl: payload.mediaUrl || payload.media_url,
            messageType: payload.messageType || payload.message_type || (payload.mediaUrl || payload.media_url ? "image" : "text"),
            isFromUser: isFromMe,
            timestamp: payload.timestamp || payload.createdAt || new Date().toISOString(),
            status: "SENT",
          },
        ];
      });
    };

    socket.on("chat_message", handleNewMessage);
    socket.on("consultation_ended", () => {
      router.push("/astrologers");
    });

    const handleAstrologerJoined = (payload: any) => {
      if (
        payload.consultationId === consultation?.id ||
        payload.id === consultation?.id ||
        payload.astrologerId === astrologerId
      ) {
        setHasAstrologerJoined(true);
        setConsultation((prev) => (prev ? { ...prev, state: "ACTIVE", astrologer_joined_at: payload.astrologerJoinedAt || new Date().toISOString() } : prev));
        setAstrologer((prev) => (prev ? { ...prev, is_online: true } : prev));
        setSessionDuration(0);
        setMessages((prev) => [
          ...prev,
          {
            id: `sys_join_${Date.now()}`,
            text: `✨ ${astrologerName} joined the chat. Consultation and billing started!`,
            isFromUser: false,
            timestamp: new Date().toISOString(),
            status: "SENT",
            isSystem: true,
          },
        ]);
      }
    };

    const handleUserJoinedRoom = (payload: any) => {
      if (
        payload.consultationId === consultation?.id &&
        (payload.userRole === "astrologer" || payload.eventType === "astrologer_joined")
      ) {
        setHasAstrologerJoined(true);
        setConsultation((prev) => (prev ? { ...prev, state: "ACTIVE" } : prev));
        setAstrologer((prev) => (prev ? { ...prev, is_online: true } : prev));
      }
    };

    const handleConsultationStatus = (payload: any) => {
      if (payload.consultationId === consultation?.id) {
        if (payload.astrologerJoined) {
          setHasAstrologerJoined(true);
          setConsultation((prev) => (prev ? { ...prev, state: "ACTIVE" } : prev));
          if (payload.astrologerJoinedAt) {
            const elapsed = Math.max(0, Math.floor((Date.now() - new Date(payload.astrologerJoinedAt).getTime()) / 1000));
            setSessionDuration(elapsed);
          }
        }
      }
    };

    const handleConsultationStarted = (payload: any) => {
      if (
        payload.consultationId === consultation?.id ||
        payload.id === consultation?.id ||
        payload.astrologerId === astrologerId
      ) {
        setAstrologer((prev) => (prev ? { ...prev, is_online: true } : prev));
        if (payload.astrologerJoined) {
          setHasAstrologerJoined(true);
          setConsultation((prev) => (prev ? { ...prev, state: "ACTIVE" } : prev));
        }
      }
    };

    const handlePresenceChanged = (payload: any) => {
      if (payload.astrologerId === astrologerId) {
        setAstrologer((prev) => (prev ? { ...prev, is_online: Boolean(payload.isOnline) } : prev));
      }
    };

    const handleConsultationTick = (tick: any) => {
      if (tick.consultationId === consultation?.id && tick.elapsedSeconds !== undefined) {
        setHasAstrologerJoined(true);
        setSessionDuration(Number(tick.elapsedSeconds));
      }
    };

    socket.on("astrologer_joined", handleAstrologerJoined);
    socket.on("user_joined_room", handleUserJoinedRoom);
    socket.on("consultation_status", handleConsultationStatus);
    socket.on("consultation_started", handleConsultationStarted);
    socket.on("astrologer_presence_changed", handlePresenceChanged);
    socket.on("consultation_tick", handleConsultationTick);

    return () => {
      socket.off("chat_message", handleNewMessage);
      socket.off("astrologer_joined", handleAstrologerJoined);
      socket.off("user_joined_room", handleUserJoinedRoom);
      socket.off("consultation_status", handleConsultationStatus);
      socket.off("consultation_started", handleConsultationStarted);
      socket.off("astrologer_presence_changed", handlePresenceChanged);
      socket.off("consultation_tick", handleConsultationTick);
      socket.off("connect", joinRoom);
    };
  }, [socket, consultation?.id, astrologerId, astrologerName]);

  // Listen for local simulated astrologer replies in standalone mode
  useEffect(() => {
    const handleLocalReply = (e: Event) => {
      const reply = (e as CustomEvent<any>).detail;
      if (!reply || (consultation?.id && reply.consultationId !== consultation.id)) return;
      setMessages((prev) => {
        if (prev.some((m) => m.id === reply.id)) return prev;
        return [
          ...prev,
          {
            id: reply.id,
            text: reply.content || reply.text || "",
            isFromUser: false,
            timestamp: reply.createdAt || new Date().toISOString(),
            status: "SENT",
          },
        ];
      });
    };
    window.addEventListener("astro_chat_reply", handleLocalReply);
    return () => window.removeEventListener("astro_chat_reply", handleLocalReply);
  }, [consultation?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handlePhotoSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      setPendingPhoto(reader.result as string);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSendMessage = async (textToSend: string, photoToSend?: string | null) => {
    const trimmed = textToSend.trim();
    const activePhoto = photoToSend !== undefined ? photoToSend : pendingPhoto;

    if ((!trimmed && !activePhoto) || !consultation?.id) return;

    const effectiveText = trimmed || (activePhoto ? "📷 Palm Photo for analysis" : "");
    const msgId = `client_${Date.now()}`;
    const newMsg: LocalChatMessage = {
      id: msgId,
      text: effectiveText,
      mediaUrl: activePhoto || undefined,
      messageType: activePhoto ? "image" : "text",
      isFromUser: true,
      timestamp: new Date().toISOString(),
      status: "SENDING",
    };

    setMessages((prev) => [...prev, newMsg]);
    setMessageText("");
    setPendingPhoto(null);
    setPaymentBanner(null);

    try {
      const sent = await consultationsService.sendMessage({
        consultationId: consultation.id,
        recipientId: astrologerId,
        content: effectiveText,
        mediaUrl: activePhoto || undefined,
        messageType: activePhoto ? "image" : "text",
        id: msgId,
      });
      if (typeof sent?.remainingBalance === "number") {
        setWalletBalance(sent.remainingBalance);
        window.dispatchEvent(
          new CustomEvent("astro_wallet_updated", { detail: { balance: sent.remainingBalance } })
        );
      }
      if (sent?.paymentStatus === "PAID") {
        setPaymentBanner(`${t("chat.payment_paid")}: ₹${Number(sent.chargedAmount ?? paidPricing.amount).toFixed(0)}`);
      }
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, status: "SENT" } : m))
      );
    } catch (err: any) {
      const msg = String(err?.message || "");
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, status: "FAILED" } : m))
      );
      if (msg.toLowerCase().includes("insufficient") || msg.toLowerCase().includes("balance") || msg.includes("402")) {
        setPaymentBanner(t("chat.insufficient"));
        setWalletOpen(true);
      } else if (msg.toLowerCase().includes("sign in") || msg.includes("401")) {
        setPaymentBanner(t("chat.login_required"));
      } else {
        setPaymentBanner(msg || t("common.error"));
      }
    }
  };

  const handleEndSession = async (redirectTo: string = "/astrologers") => {
    if (consultation?.id) {
      try {
        await consultationsService.end(consultation.id, sessionDuration);
      } catch (err) {
        console.error("Error ending session:", err);
      }
    }
    router.push(redirectTo);
  };

  const minutes = Math.floor(sessionDuration / 60);
  const seconds = sessionDuration % 60;
  const formattedTime = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  const currentCost = hasAstrologerJoined ? Math.max(0, (minutes + (seconds > 0 ? 1 : 0)) * ratePerMin) : 0;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F5ECE0] flex flex-col items-center justify-center space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#9A5B25]" />
        <span className="text-sm font-semibold text-[#3B2618]">
          Connecting with {astrologerName}...
        </span>
      </div>
    );
  }

  if (error) {
    const isSelfError = error.toLowerCase().includes("consultation with yourself");
    const isAuthError =
      error.toLowerCase().includes("unauthorized") ||
      error.toLowerCase().includes("token") ||
      error.toLowerCase().includes("auth") ||
      error.toLowerCase().includes("login");

    if (isSelfError) {
      return (
        <div className="min-h-screen bg-[#F5ECE0] flex flex-col items-center justify-center p-6 text-center space-y-4 max-w-md mx-auto">
          <div className="w-16 h-16 rounded-2xl bg-[#EFE3D3] border border-[#DECBB3] flex items-center justify-center text-3xl shadow-xs">
            👤
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-[#3B2618]">
              You Cannot Consult with Yourself
            </h2>
            <p className="text-xs text-[#7A5E4B] leading-relaxed">
              You are currently logged in as this astrologer (<strong className="text-[#3B2618]">{astrologerName}</strong>). Astrologers cannot book or chat with their own account. Please choose another certified astrologer to chat as a seeker, or open your practitioner portal.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 w-full pt-3">
            <button
              onClick={() => router.push("/astrologers")}
              className="w-full py-3 px-4 rounded-xl bg-[#FEF08A] hover:bg-[#FACC15] text-[#4A2C18] border border-[#F7C93E] text-xs font-bold transition-all shadow-2xs cursor-pointer"
            >
              Browse Available Astrologers
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-[#F5ECE0] flex flex-col items-center justify-center p-6 text-center space-y-4 max-w-sm mx-auto">
        <div className="w-16 h-16 rounded-2xl bg-amber-100 border border-[#DECBB3] flex items-center justify-center text-3xl">
          {isAuthError ? "🔐" : "⚠️"}
        </div>
        <h2 className="text-base font-bold text-[#3B2618]">{error}</h2>
        <div className="flex gap-2 w-full pt-2">
          <button
            onClick={() => router.push("/astrologers")}
            className="flex-1 py-2.5 px-4 rounded-xl border border-[#D4BFA6] text-xs font-semibold text-[#7A5E4B] hover:bg-[#EFE3D3] transition-colors"
          >
            All Astrologers
          </button>
          {isAuthError ? (
            <button
              onClick={() => router.push(`/login?redirect=/chat/${astrologerId}`)}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#FEF08A] hover:bg-[#FACC15] text-[#4A2C18] border border-[#F7C93E] text-xs font-bold transition-all"
            >
              Log In
            </button>
          ) : (
            <button
              onClick={() => initializeChat()}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#FEF08A] hover:bg-[#FACC15] text-[#4A2C18] border border-[#F7C93E] text-xs font-bold transition-all"
            >
              Retry
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5ECE0] text-[#3B2618] flex flex-col">
      {/* ── Chat Header (ChatScreen.kt line 390) ── */}
      <header className="sticky top-0 z-30 bg-[#FBF6EE] border-b border-[#DECBB3] px-3 py-2.5 flex items-center justify-between shadow-2xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => handleEndSession("/")}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-full bg-[#F7C93E] hover:bg-[#FACC15] active:bg-[#EAB308] active:scale-95 text-[#3B2618] text-xs font-extrabold border border-[#EAB308] shadow-2xs transition-all cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A5B25] focus-visible:ring-offset-1"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#3B2618]" />
            <span>Back to Home</span>
          </button>

          <div className="w-10 h-10 rounded-full bg-[#EAD9C3] border border-[#DECBB3] overflow-hidden flex items-center justify-center font-bold text-sm text-[#854D1E] flex-shrink-0">
            {astrologer?.avatar_url ? (
              <img
                src={astrologer.avatar_url}
                alt={astrologerName}
                className="w-full h-full object-cover"
                onError={(e) => {
                  const target = e.currentTarget;
                  target.onerror = null;
                  target.style.display = 'none';
                  const fallback = target.parentElement?.querySelector('.astro-chat-fallback');
                  if (fallback) (fallback as HTMLElement).style.display = 'flex';
                }}
              />
            ) : null}
            <span
              className={`w-full h-full items-center justify-center font-bold text-sm text-[#854D1E] astro-chat-fallback ${
                astrologer?.avatar_url ? 'hidden' : 'flex'
              }`}
            >
              {astrologerName.slice(0, 2).toUpperCase()}
            </span>
          </div>

          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[#3B2618] truncate">{astrologerName}</h2>
            {consultation?.state === "ACTIVE" || astrologer?.is_online ? (
              <div className="flex items-center gap-1.5 text-xs text-[#10B981] font-semibold">
                <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
                <span>Online (₹{ratePerMin}/min)</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-xs text-amber-600 font-semibold">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span>Offline &bull; Request Queued</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => router.push(`/call/${astrologerId}`)}
            className="p-2 rounded-full bg-[#DCFCE7] text-[#166534] hover:bg-emerald-200 transition-colors"
            title="Switch to Voice Call"
          >
            <Phone className="w-4 h-4" />
          </button>

          <button
            onClick={() => handleEndSession("/astrologers")}
            className="px-3 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 font-bold text-xs transition-colors"
          >
            End
          </button>
        </div>
      </header>

      {/* ── Timer and Billing Bar (Paid Chat ₹1 Status) ── */}
      <div className="bg-[#EAD9C3] border-b border-[#DECBB3] px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-bold text-[#5C3A21]">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded-full bg-[#F7C93E] text-[#3B2618] border border-[#EAB308] text-[11px] font-extrabold">
            {t("chat.paid_badge")}: ₹{paidPricing.amount} / {paidPricing.billing_unit.replace("per_", "")}
          </span>
          {hasAstrologerJoined ? (
            <span className="text-xs flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              {formattedTime}
            </span>
          ) : (
            <span className="text-xs">Waiting for {astrologerName}...</span>
          )}
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span>
            {t("chat.wallet_bal")}: ₹{walletBalance.toFixed(2)}
          </span>
          <button
            type="button"
            onClick={() => setWalletOpen(true)}
            className="px-2.5 py-1 rounded-full bg-[#3B2618] text-[#F7C93E] text-[11px] font-extrabold cursor-pointer"
          >
            + {t("chat.recharge_btn")}
          </button>
        </div>
      </div>
      {paymentBanner && (
        <div className="bg-amber-100 border-b border-amber-300 px-4 py-1.5 text-xs font-bold text-[#4A2C18] text-center">
          {paymentBanner}
        </div>
      )}

      {/* ── Waiting for Astrologer to Join Banner ── */}
      {!hasAstrologerJoined && (
        <div className="mx-4 mt-3 p-3.5 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-300 text-amber-950 shadow-xs flex items-start gap-3 max-w-2xl sm:mx-auto sm:w-full animate-in fade-in">
          <div className="p-2 rounded-xl bg-amber-100 text-amber-700 shrink-0 mt-0.5">
            <Clock className="w-4 h-4 text-amber-700 animate-pulse" />
          </div>
          <div className="space-y-0.5 min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-bold text-amber-900">
                Waiting for {astrologerName} to enter the chat
              </h4>
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 text-[10px] font-bold">
                No amount deducted
              </span>
            </div>
            <p className="text-[11px] text-amber-800 leading-relaxed">
              Your wallet will <strong>not be deducted</strong> until the astrologer enters this chat. You can type your questions or birth details below in advance.
            </p>
          </div>
        </div>
      )}

      {/* ── Messages List (ChatScreen.kt line 493) ── */}
      <div
        ref={chatContainerRef}
        className="flex-1 overflow-y-auto p-4 space-y-3 max-w-2xl w-full mx-auto"
      >
        {messages.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center text-center space-y-4">
            <p className="text-xs sm:text-sm font-medium text-[#7A5E4B]">
              🕉️ Start your consultation with {astrologerName}
            </p>
            <button
              onClick={() => handleSendMessage("Namaste Pandit Ji 🙏")}
              className="px-4 py-2 rounded-full bg-[#FBF6EE] border border-[#DECBB3] hover:bg-[#EFE3D3] text-xs font-bold text-[#3B2618] shadow-2xs transition-all"
            >
              Namaste Pandit Ji 🙏
            </button>
          </div>
        ) : (
          messages.map((message) => {
            if (message.isSystem) {
              return (
                <div key={message.id} className="flex justify-center my-2">
                  <span className="px-3 py-1 rounded-full bg-[#EFE3D3] border border-[#FEF08A] text-[11px] font-semibold text-[#4A2C18]">
                    {message.text}
                  </span>
                </div>
              );
            }

            return (
              <div
                key={message.id}
                className={`flex flex-col ${message.isFromUser ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[280px] sm:max-w-md p-2.5 rounded-2xl text-xs sm:text-sm leading-relaxed ${
                    message.isFromUser
                      ? "bg-[#D97706] text-white rounded-br-xs shadow-xs"
                      : "bg-[#EFE3D3] border border-[#FEF08A] text-[#3B2618] rounded-bl-xs shadow-2xs"
                  }`}
                >
                  {message.mediaUrl && (
                    <div className="relative mb-2 overflow-hidden rounded-xl bg-black/10 group cursor-pointer">
                      <img
                        src={message.mediaUrl}
                        alt="Palm Photo"
                        onClick={() => setSelectedImageModal(message.mediaUrl!)}
                        className="max-h-64 sm:max-h-80 w-full object-contain rounded-xl hover:opacity-95 transition-opacity"
                      />
                      <div className="absolute bottom-2 right-2 bg-black/60 text-white text-[10px] px-2 py-0.5 rounded-md flex items-center gap-1 opacity-80 group-hover:opacity-100">
                        <ZoomIn className="w-3 h-3" />
                        <span>Tap to zoom</span>
                      </div>
                    </div>
                  )}
                  {message.text && (
                    <p className="px-1.5 whitespace-pre-wrap">{message.text}</p>
                  )}
                </div>

                {message.isFromUser && message.status === "SENDING" && (
                  <span className="text-[10px] text-[#9C806C] mr-1 mt-0.5">Sending...</span>
                )}
                {message.isFromUser && message.status === "FAILED" && (
                  <span className="text-[10px] text-rose-500 mr-1 mt-0.5">Not delivered</span>
                )}
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* ── Fixed Input Bar (ChatScreen.kt line 593) ── */}
      <div className="sticky bottom-0 bg-[#FBF6EE] border-t border-[#DECBB3] p-2.5 sm:p-3 shadow-lg">
        {/* Pending Palm Photo Preview Bar */}
        {pendingPhoto && (
          <div className="max-w-2xl mx-auto mb-2.5 p-2 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-300 rounded-2xl flex items-center justify-between shadow-2xs">
            <div className="flex items-center gap-3">
              <img
                src={pendingPhoto}
                alt="Palm preview"
                className="w-12 h-12 object-cover rounded-xl border-2 border-amber-300 shadow-2xs"
              />
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-amber-950">✋ Palm Photo Attached</span>
                  <span className="text-[10px] bg-amber-200 text-amber-900 font-bold px-1.5 py-0.2 rounded">Ready</span>
                </div>
                <p className="text-[11px] text-[#7A5E4B]">Pandit {astrologerName} will inspect your hand lines</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPendingPhoto(null)}
              className="p-1.5 text-[#9C806C] hover:text-[#5A3E2B] rounded-lg hover:bg-amber-100/60 transition-colors"
              title="Remove photo"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage(messageText);
          }}
          className="max-w-2xl mx-auto flex items-center gap-2"
        >
          {/* Photo / Palm Upload Button */}
          <label
            className="w-10 h-10 rounded-full bg-[#EFE3D3] border border-[#DECBB3] hover:bg-[#EAD9C3] text-amber-800 flex items-center justify-center transition-all cursor-pointer flex-shrink-0 shadow-2xs"
            title="Upload Palm Photo for Reading"
          >
            <Camera className="w-4 h-4 text-[#9A5B25]" />
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handlePhotoSelected}
            />
          </label>

          <input
            type="text"
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            placeholder={pendingPhoto ? "Add note (e.g. Right hand, career lines)..." : "Type a message or attach palm photo..."}
            className="flex-1 px-4 py-2.5 bg-[#FBF6EE] border border-[#DECBB3] focus:border-[#9A5B25] rounded-full text-xs sm:text-sm text-[#3B2618] focus:outline-none transition-colors"
          />

          <button
            type="submit"
            disabled={!messageText.trim() && !pendingPhoto}
            className="w-10 h-10 rounded-full bg-[#D97706] hover:bg-[#B45309] disabled:opacity-40 text-white flex items-center justify-center transition-all flex-shrink-0 cursor-pointer shadow-xs"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>

      {/* ── Image Lightbox Modal ── */}
      {selectedImageModal && (
        <div
          onClick={() => setSelectedImageModal(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="relative max-w-4xl max-h-[90vh] flex flex-col items-center">
            <button
              onClick={() => setSelectedImageModal(null)}
              className="absolute -top-10 right-0 text-white/80 hover:text-white p-2"
            >
              <X className="w-6 h-6" />
            </button>
            <img
              src={selectedImageModal}
              alt="Enlarged Palm Photo"
              className="max-w-full max-h-[85vh] object-contain rounded-2xl shadow-2xl"
            />
            <p className="text-white/80 text-xs mt-2 font-medium">Click anywhere to close</p>
          </div>
        </div>
      )}

      {walletOpen && (
        <WalletModal
          currentBalance={walletBalance}
          onClose={() => setWalletOpen(false)}
          onSuccess={(newBal) => {
            setWalletBalance(newBal);
            setWalletOpen(false);
            setPaymentBanner(null);
            window.dispatchEvent(new CustomEvent("astro_wallet_updated", { detail: { balance: newBal } }));
          }}
        />
      )}
    </div>
  );
}
