"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Home, Phone, MessageCircle } from "lucide-react";

function RemediesHandsIcon({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-5 h-5"
      fill="none"
      stroke={active ? "#3B2618" : "#7A5E4B"}
      strokeWidth={active ? 2.1 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {/* Folded Namaste / Remedies Hands matching reference icon */}
      <path d="M12 3.5c-.8 0-1.4.7-1.7 1.8L8.2 13l-2.1 2.4c-.6.7-.5 1.8.2 2.4l1.4 1.1c.6.5 1.5.4 2-.2L12 16l2.3 2.7c.5.6 1.4.7 2 .2l1.4-1.1c.7-.6.8-1.7.2-2.4L15.8 13l-2.1-7.7c-.3-1.1-.9-1.8-1.7-1.8Z" />
      <path d="M12 4.5V16" />
      <path d="M7.5 20.5h9" />
    </svg>
  );
}

function MuhurthamNavIcon({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-5 h-5"
      fill="none"
      stroke={active ? "#3B2618" : "#7A5E4B"}
      strokeWidth={active ? 2.1 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 9.5h17" />
      <path d="M8 3v3.5" />
      <path d="M16 3v3.5" />
      <circle cx="12" cy="14.8" r="3.2" />
      <path d="M12 13.2v1.6l1.2.8" />
    </svg>
  );
}

function BottomNavInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const channel = searchParams.get("channel");

  // Hide on Admin, Astrologer, Auth, Support, Settings, and active Chat/Call rooms
  if (
    !pathname ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/astrologer/") ||
    pathname === "/astrologer" ||
    pathname.startsWith("/chat/") ||
    pathname.startsWith("/call/") ||
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/support" ||
    pathname === "/settings"
  ) {
    return null;
  }

  const isHome = pathname === "/";
  const isCall = pathname === "/astrologers" && channel === "call";
  const isChat = pathname === "/astrologers" && channel !== "call";
  const isRemedies = pathname === "/pooja" || pathname === "/shop";
  const isMuhurtham = pathname === "/muhurat";

  // Exact sequence requested: Home, Call, Chat, Remedies, Muhurtham
  const tabs = [
    {
      key: "home",
      label: "Home",
      href: "/",
      active: isHome,
      renderIcon: (active: boolean) => (
        <Home
          className={`w-5 h-5 ${
            active ? "text-[#3B2618] fill-[#3B2618]" : "text-[#7A5E4B]"
          }`}
        />
      ),
    },
    {
      key: "call",
      label: "Call",
      href: "/astrologers?channel=call",
      active: isCall,
      renderIcon: (active: boolean) => (
        <Phone
          className={`w-5 h-5 ${
            active ? "text-[#3B2618] fill-[#3B2618]" : "text-[#7A5E4B]"
          }`}
        />
      ),
    },
    {
      key: "chat",
      label: "Chat",
      href: "/astrologers?channel=chat",
      active: isChat,
      renderIcon: (active: boolean) => (
        <MessageCircle
          className={`w-5 h-5 ${
            active ? "text-[#3B2618] fill-[#3B2618]" : "text-[#7A5E4B]"
          }`}
        />
      ),
    },
    {
      key: "remedies",
      label: "Remedies",
      href: "/pooja",
      active: isRemedies,
      renderIcon: (active: boolean) => <RemediesHandsIcon active={active} />,
    },
    {
      key: "muhurtham",
      label: "Muhurtham",
      href: "/muhurat",
      active: isMuhurtham,
      renderIcon: (active: boolean) => <MuhurthamNavIcon active={active} />,
    },
  ];

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#FBF6EE]/95 backdrop-blur-md border-t-2 border-[#DECBB3] grid grid-cols-5 items-center md:hidden shadow-[0_-4px_16px_rgba(59,38,24,0.06)]"
    >
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          className={`flex flex-col items-center justify-center gap-0.5 h-full transition-colors ${
            tab.active ? "text-[#3B2618]" : "text-[#7A5E4B] hover:text-[#3B2618]"
          }`}
        >
          <span
            className={`px-2.5 py-1 rounded-full transition-colors ${
              tab.active ? "bg-[#F7C93E]/35" : ""
            }`}
          >
            {tab.renderIcon(tab.active)}
          </span>
          <span
            className={`text-[10px] sm:text-[11px] leading-tight ${
              tab.active ? "font-extrabold text-[#3B2618]" : "font-semibold text-[#7A5E4B]"
            }`}
          >
            {tab.label}
          </span>
        </Link>
      ))}
    </nav>
  );
}

export default function MobileBottomNav() {
  return (
    <Suspense fallback={null}>
      <BottomNavInner />
    </Suspense>
  );
}
