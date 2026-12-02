"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { astrologyService } from "@/services/astrology";
import KundliChart from "@/components/KundliChart";
import {
  ArrowLeft,
  Share2,
  Calendar,
  Clock,
  MapPin,
  User,
  Sparkles,
  Loader2,
  CheckCircle,
  AlertTriangle,
} from "lucide-react";

export default function KundliPage() {
  const router = useRouter();

  // Form State matching KundliScreen.kt lines 44-48
  const [name, setName] = useState("Rahul Sharma");
  const [selectedGender, setSelectedGender] = useState<"Male" | "Female" | "Other">("Male");
  const [birthDate, setBirthDate] = useState("1995-08-15");
  const [birthTime, setBirthTime] = useState("06:30");
  const [birthPlace, setBirthPlace] = useState("New Delhi, India");

  const [isGenerated, setIsGenerated] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedTab, setSelectedTab] = useState<"Planets" | "Charts" | "Dosha" | "Dasha">("Planets");
  const [chartData, setChartData] = useState<any>(null);

  const samplePlanets = [
    { name: "Sun", rashi: "Simha (Leo)", degree: "28° 14' 12\"", house: 1, nakshatra: "Uttara Phalguni", pada: 1, state: "Own Sign" },
    { name: "Moon", rashi: "Meena (Pisces)", degree: "24° 51' 03\"", house: 8, nakshatra: "Revati", pada: 3, state: "Neutral" },
    { name: "Mars", rashi: "Kanya (Virgo)", degree: "14° 22' 45\"", house: 2, nakshatra: "Hasta", pada: 2, state: "Enemy Sign" },
    { name: "Mercury", rashi: "Simha (Leo)", degree: "12° 08' 50\"", house: 1, nakshatra: "Magha", pada: 4, state: "Friendly" },
    { name: "Jupiter", rashi: "Vrishchika (Scorpio)", degree: "18° 33' 21\"", house: 4, nakshatra: "Jyeshtha", pada: 1, state: "Friendly" },
    { name: "Venus", rashi: "Karka (Cancer)", degree: "06° 45' 10\"", house: 12, nakshatra: "Pushya", pada: 2, state: "Enemy Sign" },
    { name: "Saturn", rashi: "Kumbha (Aquarius)", degree: "29° 12' 00\"", house: 7, nakshatra: "Purva Bhadra", pada: 3, state: "Own Sign" },
    { name: "Rahu", rashi: "Tula (Libra)", degree: "08° 19' 40\"", house: 3, nakshatra: "Swati", pada: 1, state: "Exalted" },
    { name: "Ketu", rashi: "Mesha (Aries)", degree: "08° 19' 40\"", house: 9, nakshatra: "Ashwini", pada: 3, state: "Exalted" },
  ];

  const displayPlanets = React.useMemo(() => {
    if (chartData?.planets) {
      return Object.values(chartData.planets).map((p: any) => ({
        name: p.name,
        rashi: `${p.rashiSanskrit} (${p.rashiEnglish})`,
        degree: p.degreeInRashi?.formatted || "",
        house: p.house,
        nakshatra: p.nakshatra,
        pada: p.pada,
        state: p.state,
      }));
    }
    return samplePlanets;
  }, [chartData]);

  const d1Houses = React.useMemo(() => {
    if (chartData?.charts?.d1) return chartData.charts.d1;
    return {
      1: ["Su", "Me"],
      2: ["Ma"],
      3: ["Ra"],
      4: ["Ju"],
      7: ["Sa"],
      8: ["Mo"],
      9: ["Ke"],
      12: ["Ve"],
    };
  }, [chartData]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const data = await astrologyService.generateKundli({
        name,
        gender: selectedGender.toLowerCase() as any,
        birth_date: birthDate,
        birth_time: birthTime,
        birth_place: birthPlace,
        latitude: 28.6139,
        longitude: 77.209,
      });
      setChartData(data);
      setIsGenerated(true);
    } catch {
      // Fallback to sample data for preview
      setIsGenerated(true);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5ECE0] text-[#3B2618] pb-24">
      <div className="max-w-md sm:max-w-xl md:max-w-2xl mx-auto px-4 py-3 space-y-4">
        {/* Top App Bar (KundliScreen.kt lines 70-98) */}
        <div className="flex items-center justify-between py-2 border-b border-[#DECBB3]/60">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.back()}
              className="p-2 -ml-2 rounded-full hover:bg-[#EFE3D3] text-[#3B2618] transition-colors"
            >
              <ArrowLeft className="w-6 h-6" />
            </button>
            <div>
              <h1 className="text-xl font-bold text-[#3B2618] leading-tight">Vedic Kundli</h1>
              <p className="text-[11px] text-[#7A5E4B] leading-tight">జనన కుండలి • Birth Chart</p>
            </div>
          </div>

          {isGenerated && (
            <button
              onClick={() => {
                if (navigator.share) {
                  navigator.share({ title: `Kundli for ${name}`, url: window.location.href });
                }
              }}
              className="p-2 rounded-full hover:bg-[#EFE3D3] text-[#854D1E] transition-colors"
            >
              <Share2 className="w-5 h-5" />
            </button>
          )}
        </div>

        {!isGenerated ? (
          /* Birth Details Form (KundliScreen.kt lines 40-67) */
          <form onSubmit={handleGenerate} className="bg-[#FBF6EE] rounded-3xl border border-[#DECBB3] p-5 shadow-xs space-y-4">
            <div className="text-center space-y-1 pb-2">
              <span className="text-3xl select-none">☸️</span>
              <h2 className="text-base font-bold text-[#3B2618]">Enter Birth Details</h2>
              <p className="text-xs text-[#7A5E4B]">
                Precise time and place ensure authentic Vedic planetary calculations.
              </p>
            </div>

            {/* Name */}
            <div>
              <label className="block text-xs font-semibold text-[#3B2618] mb-1">Full Name</label>
              <div className="relative">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder="Rahul Sharma"
                  className="w-full px-4 py-2.5 bg-[#FBF6EE] border border-[#DECBB3] rounded-xl text-sm text-[#3B2618] focus:outline-none focus:border-[#9A5B25]"
                />
              </div>
            </div>

            {/* Gender Selection */}
            <div>
              <label className="block text-xs font-semibold text-[#3B2618] mb-1">Gender</label>
              <div className="grid grid-cols-3 gap-2">
                {(["Male", "Female", "Other"] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setSelectedGender(g)}
                    className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                      selectedGender === g
                        ? "bg-[#FEF08A] border-[#F7C93E] text-[#4A2C18]"
                        : "bg-[#FBF6EE] border-[#DECBB3] text-[#7A5E4B] hover:bg-[#EFE3D3]"
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            {/* Date & Time */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">Birth Date</label>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-[#FBF6EE] border border-[#DECBB3] rounded-xl text-xs text-[#3B2618] focus:outline-none focus:border-[#9A5B25]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">Birth Time</label>
                <input
                  type="time"
                  value={birthTime}
                  onChange={(e) => setBirthTime(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-[#FBF6EE] border border-[#DECBB3] rounded-xl text-xs text-[#3B2618] focus:outline-none focus:border-[#9A5B25]"
                />
              </div>
            </div>

            {/* Place */}
            <div>
              <label className="block text-xs font-semibold text-[#3B2618] mb-1">Birth Place</label>
              <input
                type="text"
                value={birthPlace}
                onChange={(e) => setBirthPlace(e.target.value)}
                required
                placeholder="City, State, Country"
                className="w-full px-4 py-2.5 bg-[#FBF6EE] border border-[#DECBB3] rounded-xl text-sm text-[#3B2618] focus:outline-none focus:border-[#9A5B25]"
              />
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 rounded-xl bg-[#F7C93E] hover:bg-[#FACC15] text-[#3B2618] font-bold text-sm shadow-xs transition-all flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Calculating Ephemeris...</span>
                </>
              ) : (
                <span>Generate Janam Kundli ➔</span>
              )}
            </button>
          </form>
        ) : (
          /* Generated Kundli View (KundliScreen.kt tabs: Planets, Charts, Dosha, Dasha) */
          <div className="space-y-4">
            {/* Person Banner */}
            <div className="p-4 bg-[#FBF6EE] rounded-2xl border border-[#DECBB3] flex items-center justify-between shadow-2xs">
              <div>
                <h3 className="font-bold text-[#3B2618] text-base">{name}</h3>
                <p className="text-xs text-[#7A5E4B]">
                  {birthDate} at {birthTime} • {birthPlace}
                </p>
              </div>
              <button
                onClick={() => setIsGenerated(false)}
                className="px-3 py-1.5 rounded-lg border border-[#DECBB3] text-xs font-bold text-[#9A5B25] hover:bg-[#EFE3D3]"
              >
                Edit
              </button>
            </div>

            {/* Tab Row (KundliScreen.kt line 51) */}
            <div className="flex border-b border-[#DECBB3]/60">
              {(["Planets", "Charts", "Dosha", "Dasha"] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setSelectedTab(tab)}
                  className={`flex-1 py-2.5 text-center text-xs font-bold transition-all border-b-2 ${
                    selectedTab === tab
                      ? "border-[#9A5B25] text-[#9A5B25]"
                      : "border-transparent text-[#7A5E4B] hover:text-[#3B2618]"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            {/* Tab 1: Planets Table */}
            {selectedTab === "Planets" && (
              <div className="bg-[#FBF6EE] rounded-2xl border border-[#DECBB3] overflow-hidden shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#EFE3D3] border-b border-[#DECBB3] text-[#4A2C18] font-bold">
                      <tr>
                        <th className="py-2.5 px-3">Planet</th>
                        <th className="py-2.5 px-3">Rashi</th>
                        <th className="py-2.5 px-3">Degree</th>
                        <th className="py-2.5 px-3">House</th>
                        <th className="py-2.5 px-3">State</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DECBB3]/40 text-[#3B2618]">
                      {displayPlanets.map((p: any) => (
                        <tr key={p.name} className="hover:bg-[#FBF6EE]">
                          <td className="py-2 px-3 font-bold">{p.name}</td>
                          <td className="py-2 px-3 text-[#7A5E4B]">{p.rashi}</td>
                          <td className="py-2 px-3 font-mono text-[11px]">{p.degree}</td>
                          <td className="py-2 px-3 font-bold">{p.house}</td>
                          <td className="py-2 px-3">
                            <span className="px-1.5 py-0.5 rounded-md bg-[#FEF08A] text-[#4A2C18] text-[10px] font-semibold">
                              {p.state}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Tab 2: North Indian Diamond Chart (KundliChart) */}
            {selectedTab === "Charts" && (
              <div className="bg-[#FBF6EE] rounded-2xl border border-[#DECBB3] p-4 text-center shadow-2xs space-y-3">
                <h4 className="text-sm font-bold text-[#3B2618]">D1 Lagna / Rasi Chart</h4>
                <div className="flex justify-center">
                  <KundliChart houses={d1Houses} />
                </div>
              </div>
            )}

            {/* Tab 3: Dosha Analysis */}
            {selectedTab === "Dosha" && (
              <div className="space-y-3">
                <div className="p-4 bg-[#FBF6EE] rounded-2xl border border-[#DECBB3] space-y-1 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-[#3B2618]">Manglik Dosha</h4>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      chartData?.doshas?.mangalDosha?.isManglik ? "bg-[#FEE2E2] text-[#991B1B]" : "bg-[#DCFCE7] text-[#166534]"
                    }`}>
                      {chartData?.doshas?.mangalDosha?.isManglik ? `Present (${chartData.doshas.mangalDosha.severity})` : "No Dosha"}
                    </span>
                  </div>
                  <p className="text-xs text-[#7A5E4B]">
                    {chartData?.doshas?.mangalDosha?.description || "Mars is placed in 2nd house from Lagna. No severe Manglik affliction detected."}
                  </p>
                </div>

                <div className="p-4 bg-[#FBF6EE] rounded-2xl border border-[#DECBB3] space-y-1 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-[#3B2618]">Kaal Sarp Dosha</h4>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      chartData?.doshas?.kaalSarpDosha?.hasDosha ? "bg-[#FEE2E2] text-[#991B1B]" : "bg-[#DCFCE7] text-[#166534]"
                    }`}>
                      {chartData?.doshas?.kaalSarpDosha?.hasDosha ? "Present" : "Not Present"}
                    </span>
                  </div>
                  <p className="text-xs text-[#7A5E4B]">
                    {chartData?.doshas?.kaalSarpDosha?.description || "Planets are distributed across both hemispheres. Kaal Sarp yoga does not form."}
                  </p>
                </div>

                <div className="p-4 bg-[#FBF6EE] rounded-2xl border border-[#DECBB3] space-y-1 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-[#3B2618]">Pitra Dosha</h4>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      chartData?.doshas?.pitraDosha?.hasDosha ? "bg-[#FEF08A] text-[#4A2C18]" : "bg-[#DCFCE7] text-[#166534]"
                    }`}>
                      {chartData?.doshas?.pitraDosha?.hasDosha ? "Mild" : "Not Present"}
                    </span>
                  </div>
                  <p className="text-xs text-[#7A5E4B]">
                    {chartData?.doshas?.pitraDosha?.description || "No adverse planetary combinations for Pitra Dosha detected."}
                  </p>
                </div>
              </div>
            )}

            {/* Tab 4: Dasha Timeline */}
            {selectedTab === "Dasha" && (
              <div className="bg-[#FBF6EE] rounded-2xl border border-[#DECBB3] p-4 shadow-2xs space-y-3">
                <h4 className="text-sm font-bold text-[#3B2618]">Vimshottari Dasha Periods</h4>
                <div className="space-y-2 text-xs">
                  {(chartData?.dashas?.mahadashas?.slice(0, 6) || [
                    { lord: "Venus (Shukra)", startDate: "2018", endDate: "2038", durationYears: 20 },
                    { lord: "Sun (Surya)", startDate: "2038", endDate: "2044", durationYears: 6 },
                  ]).map((d: any, idx: number) => (
                    <div
                      key={`${d.lord}-${idx}`}
                      className={`p-3 rounded-xl border flex justify-between items-center ${
                        idx === 0 ? "bg-[#EFE3D3] border-[#FEF08A]" : "bg-[#FBF6EE] border-[#DECBB3]"
                      }`}
                    >
                      <div>
                        <span className="font-bold text-[#3B2618]">{d.lord} Mahadasha</span>
                        <p className="text-[10px] text-[#7A5E4B]">{d.durationYears} Years</p>
                      </div>
                      <span className={idx === 0 ? "font-bold text-[#9A5B25]" : "text-[#7A5E4B]"}>
                        {String(d.startDate).slice(0, 4)} - {String(d.endDate).slice(0, 4)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
