"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Search } from "lucide-react";

export default function MuhuratPage() {
  const router = useRouter();

  // Categories from mobile app (MuhuratScreen.kt line 82)
  const categories = [
    { id: "marriage", title: "Marriage Muhurtham", icon: "💍", desc: "Vivaha Muhurtham for lifelong marital harmony and prosperity." },
    { id: "housewarming", title: "Griha Pravesh", icon: "🏡", desc: "Auspicious timing for entering a new home or house warming rituals." },
    { id: "vehicle", title: "Vehicle Purchase", icon: "🚗", desc: "Vahan Kharidi Muhurat for safe journeys and vehicle longevity." },
    { id: "jobbusiness", title: "Job & Business Opening", icon: "💼", desc: "Shubh Muhurat for new ventures, office opening, or joining job." },
    { id: "naming", title: "Namkaran Ceremony", icon: "👶", desc: "Auspicious naming ceremony timing according to Janma Nakshatra." },
    { id: "education", title: "Vidyaarambh & Study", icon: "🎓", desc: "Commencement of education, admission, or competitive exams." },
    { id: "travel", title: "Yatra & Long Travel", icon: "✈️", desc: "Auspicious departure timing avoiding Disha Shool." },
    { id: "religious", title: "Religious Ceremonies", icon: "🕉️", desc: "Havan, Yagna, Satyanarayan Katha, and spiritual observances." },
  ];

  return (
    <div className="min-h-screen bg-[#F5ECE0] text-[#3B2618] pb-24">
      <div className="max-w-md sm:max-w-xl md:max-w-2xl mx-auto px-4 py-3 space-y-4">
        {/* Top App Bar (MuhuratScreen.kt lines 33-49) */}
        <div className="flex items-center justify-between py-2 border-b border-[#DECBB3]/60">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.back()}
              className="p-2 -ml-2 rounded-full hover:bg-[#EFE3D3] text-[#3B2618] transition-colors"
            >
              <ArrowLeft className="w-6 h-6" />
            </button>
            <h1 className="text-xl font-bold text-[#3B2618]">Book Muhurtham</h1>
          </div>

          <div className="p-2 text-[#7A5E4B]">
            <Search className="w-5 h-5" />
          </div>
        </div>

        {/* Headline & Description (MuhuratScreen.kt lines 66-78) */}
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-bold text-[#3B2618]">
            Book Your Auspicious Muhurtham
          </h2>
          <p className="text-xs sm:text-sm text-[#7A5E4B] leading-relaxed">
            Choose a Muhurat to discover the most favorable date and time for your important life events.
          </p>
        </div>

        {/* Categories List (MuhuratScreen.kt lines 81-89) */}
        <div className="space-y-3 pt-2">
          <h3 className="text-sm font-bold text-[#3B2618]">Select Auspicious Event Category</h3>
          <div className="space-y-2.5">
            {categories.map((cat) => (
              <div
                key={cat.id}
                onClick={() => router.push(`/astrologers?service=muhurat&channel=chat`)}
                className="p-4 bg-[#FBF6EE] rounded-2xl border border-[#DECBB3] shadow-2xs hover:shadow-xs transition-all cursor-pointer flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-[#FEF08A] border border-[#F7C93E] flex items-center justify-center text-2xl flex-shrink-0">
                    {cat.icon}
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-[#3B2618] truncate">{cat.title}</h4>
                    <p className="text-xs text-[#7A5E4B] mt-0.5 leading-tight">{cat.desc}</p>
                  </div>
                </div>

                <button className="px-3 py-1.5 rounded-lg bg-[#FEF08A] text-[#4A2C18] text-xs font-bold flex-shrink-0">
                  Select
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
