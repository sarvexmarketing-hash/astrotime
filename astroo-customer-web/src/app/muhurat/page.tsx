"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { poojaService } from "@/services/pooja";
import { SEED_POOJA_AND_SHOP } from "@/lib/mock-store";
import { ArrowLeft, Search, X, CheckCircle, Loader2, Calendar } from "lucide-react";

interface MuhuratCategory {
  id: string;
  title: string;
  image: string;
  desc: string;
  dakshina: number;
}

const CATEGORIES: MuhuratCategory[] = [
  {
    id: "marriage",
    title: "Marriage Muhurtham",
    image: "/images/muhurat_marriage.jpg",
    desc: "Vivaha Muhurtham for lifelong marital harmony and prosperity.",
    dakshina: 1500,
  },
  {
    id: "housewarming",
    title: "Griha Pravesh",
    image: "/images/muhurat_grihapravesh.jpg",
    desc: "Auspicious timing for entering a new home or house warming rituals.",
    dakshina: 1500,
  },
  {
    id: "vehicle",
    title: "Vehicle Purchase",
    image: "/images/muhurat_vehicle.jpg",
    desc: "Vahan Kharidi Muhurat for safe journeys and vehicle longevity.",
    dakshina: 751,
  },
  {
    id: "jobbusiness",
    title: "Job & Business Opening",
    image: "/images/muhurat_business.jpg",
    desc: "Shubh Muhurat for new ventures, office opening, or joining job.",
    dakshina: 1100,
  },
  {
    id: "naming",
    title: "Namkaran Ceremony",
    image: "/images/muhurat_namkaran.jpg",
    desc: "Auspicious naming ceremony timing according to Janma Nakshatra.",
    dakshina: 999,
  },
  {
    id: "education",
    title: "Vidyaarambh & Study",
    image: "/images/muhurat_vidyaarambh.jpg",
    desc: "Commencement of education, admission, or competitive exams.",
    dakshina: 751,
  },
  {
    id: "travel",
    title: "Yatra & Long Travel",
    image: "/images/muhurat_yatra.jpg",
    desc: "Auspicious departure timing avoiding Disha Shool.",
    dakshina: 501,
  },
  {
    id: "religious",
    title: "Religious Ceremonies",
    image: "/images/pooja_remedy_card.jpg",
    desc: "Havan, Yagna, Satyanarayan Katha, and spiritual observances.",
    dakshina: 1500,
  },
];

export default function MuhuratPage() {
  const router = useRouter();
  const [searchActive, setSearchActive] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Booking Modal State
  const [selectedCategory, setSelectedCategory] = useState<MuhuratCategory | null>(null);
  const [devoteeName, setDevoteeName] = useState("");
  const [bookingDate, setBookingDate] = useState(new Date().toISOString().split("T")[0]);
  const [bookingTime, setBookingTime] = useState("10:30");
  const [city, setCity] = useState("");
  const [gotra, setGotra] = useState("");
  const [nakshatra, setNakshatra] = useState("");
  const [sankalp, setSankalp] = useState("");
  const [isBooking, setIsBooking] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState<string | null>(null);

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return CATEGORIES;
    return CATEGORIES.filter(
      (c) => c.title.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const openBookingModal = (cat: MuhuratCategory) => {
    setBookingSuccess(null);
    setSelectedCategory(cat);
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCategory) return;

    try {
      setIsBooking(true);
      await poojaService.bookService({
        pooja_service_id: SEED_POOJA_AND_SHOP[0].id,
        scheduled_date: bookingDate,
        bookingDate,
        bookingTime,
        city: city || "India",
        gotra: gotra || "Kashyapa",
        nakshatra: nakshatra || undefined,
        devotee_names: [devoteeName.trim() || "Seeker"],
        sankalp: `Muhurtham: ${selectedCategory.title}${
          sankalp ? ` | ${sankalp}` : ""
        }`,
      });
      setBookingSuccess(
        `${selectedCategory.title} booked for ${bookingDate} at ${bookingTime}!`
      );
    } catch (err: any) {
      alert(err?.message || "Failed to book Muhurtham.");
    } finally {
      setIsBooking(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5ECE0] text-[#3B2618] pb-24">
      <div className="max-w-md sm:max-w-xl md:max-w-2xl mx-auto px-4 py-3 space-y-4">
        {/* Top App Bar */}
        <div className="flex items-center justify-between py-2 border-b border-[#DECBB3]/60">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => router.back()}
              className="p-2 -ml-2 rounded-full hover:bg-[#EFE3D3] text-[#3B2618] transition-colors cursor-pointer"
              aria-label="Go Back"
            >
              <ArrowLeft className="w-6 h-6" />
            </button>
            <h1 className="text-xl font-bold text-[#3B2618]">Book Muhurtham</h1>
          </div>

          <div className="flex items-center gap-1">
            <Link
              href="/bookings"
              className="p-2 rounded-full hover:bg-[#EFE3D3] text-[#9A5B25] transition-colors"
              title="My Bookings"
            >
              <Calendar className="w-5 h-5" />
            </Link>
            <button
              type="button"
              onClick={() => setSearchActive((prev) => !prev)}
              className="p-2 rounded-full hover:bg-[#EFE3D3] text-[#7A5E4B] transition-colors cursor-pointer"
              aria-label="Search Muhurtham"
            >
              {searchActive ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Collapsible Search */}
        {searchActive && (
          <div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Marriage, Griha Pravesh, Vehicle, Naming..."
              className="w-full px-4 py-2.5 bg-[#FBF6EE] border border-[#DECBB3] rounded-xl text-sm text-[#3B2618] focus:outline-none focus:border-[#9A5B25]"
            />
          </div>
        )}

        {/* Headline & Description */}
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-bold text-[#3B2618]">
            Book Your Auspicious Muhurtham
          </h2>
          <p className="text-sm text-[#7A5E4B] leading-relaxed">
            Select an auspicious event below to reserve a personalized Vedic Muhurtham consultation and booking.
          </p>
        </div>

        {/* Categories List */}
        <div className="space-y-3 pt-2">
          <h3 className="text-base font-bold text-[#3B2618]">Select Auspicious Event Category</h3>
          <div className="space-y-3">
            {filteredCategories.map((cat) => (
              <div
                key={cat.id}
                onClick={() => openBookingModal(cat)}
                className="p-3.5 bg-[#FBF6EE] rounded-2xl border border-[#DECBB3] shadow-2xs hover:border-[#16A34A] hover:shadow-xs transition-all cursor-pointer flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border border-[#DECBB3] bg-[#EFE3D3] flex-shrink-0 shadow-2xs">
                    <img
                      src={cat.image}
                      alt={cat.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-base font-bold text-[#3B2618] truncate">{cat.title}</h4>
                    <p className="text-xs sm:text-sm text-[#7A5E4B] mt-0.5 leading-snug">{cat.desc}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openBookingModal(cat);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] border border-[#15803D] text-white text-xs sm:text-sm font-extrabold flex-shrink-0 cursor-pointer transition-colors shadow-2xs"
                >
                  Book
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Muhurtham Booking Modal */}
      {selectedCategory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
          <div className="bg-[#FBF6EE] rounded-3xl p-5 max-w-md w-full shadow-2xl border border-[#DECBB3] space-y-4 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#DECBB3]/60 pb-2.5">
              <div className="flex items-center gap-3 min-w-0 pr-2">
                <div className="w-12 h-12 rounded-xl overflow-hidden border border-[#DECBB3] bg-[#EFE3D3] shrink-0">
                  <img
                    src={selectedCategory.image}
                    alt={selectedCategory.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#9A5B25] block">
                    Muhurtham Booking
                  </span>
                  <h3 className="text-base font-extrabold text-[#3B2618] truncate">
                    {selectedCategory.title}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCategory(null)}
                className="p-1.5 rounded-full hover:bg-[#EFE3D3] cursor-pointer"
                aria-label="Close Booking Modal"
              >
                <X className="w-5 h-5 text-[#5A3E2B]" />
              </button>
            </div>

            {bookingSuccess ? (
              <div className="py-6 text-center space-y-3">
                <CheckCircle className="w-12 h-12 text-[#16A34A] mx-auto" />
                <p className="text-sm font-extrabold text-[#166534]">{bookingSuccess}</p>
                <div className="flex items-center justify-center gap-2 pt-2">
                  <Link
                    href="/bookings"
                    className="px-4 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] border border-[#15803D] text-xs font-extrabold text-white"
                  >
                    View Bookings ➔
                  </Link>
                  <button
                    type="button"
                    onClick={() => setSelectedCategory(null)}
                    className="px-4 py-2 rounded-xl bg-[#EFE3D3] border border-[#DECBB3] text-xs font-bold text-[#3B2618] cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConfirmBooking} className="space-y-3 text-sm">
                <div>
                  <label className="block font-bold text-[#3B2618] mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={devoteeName}
                    onChange={(e) => setDevoteeName(e.target.value)}
                    placeholder="e.g., Aarav Sharma"
                    className="w-full px-3 py-2 bg-[#F5ECE0] border border-[#DECBB3] rounded-xl focus:outline-none focus:border-[#9A5B25]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-bold text-[#3B2618] mb-1">Preferred Date</label>
                    <input
                      type="date"
                      required
                      value={bookingDate}
                      onChange={(e) => setBookingDate(e.target.value)}
                      className="w-full px-3 py-2 bg-[#F5ECE0] border border-[#DECBB3] rounded-xl focus:outline-none focus:border-[#9A5B25]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#3B2618] mb-1">Preferred Time</label>
                    <input
                      type="time"
                      required
                      value={bookingTime}
                      onChange={(e) => setBookingTime(e.target.value)}
                      className="w-full px-3 py-2 bg-[#F5ECE0] border border-[#DECBB3] rounded-xl focus:outline-none focus:border-[#9A5B25]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-bold text-[#3B2618] mb-1">City / Place</label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g., Hyderabad"
                      className="w-full px-3 py-2 bg-[#F5ECE0] border border-[#DECBB3] rounded-xl focus:outline-none focus:border-[#9A5B25]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#3B2618] mb-1">Gotra</label>
                    <input
                      type="text"
                      value={gotra}
                      onChange={(e) => setGotra(e.target.value)}
                      placeholder="e.g., Kashyapa"
                      className="w-full px-3 py-2 bg-[#F5ECE0] border border-[#DECBB3] rounded-xl focus:outline-none focus:border-[#9A5B25]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-[#3B2618] mb-1">Janma Nakshatra / Rashi (Optional)</label>
                  <input
                    type="text"
                    value={nakshatra}
                    onChange={(e) => setNakshatra(e.target.value)}
                    placeholder="e.g., Rohini Nakshatra / Vrishabha Rashi"
                    className="w-full px-3 py-2 bg-[#F5ECE0] border border-[#DECBB3] rounded-xl focus:outline-none focus:border-[#9A5B25]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#3B2618] mb-1">Notes / Sankalp</label>
                  <textarea
                    rows={2}
                    value={sankalp}
                    onChange={(e) => setSankalp(e.target.value)}
                    placeholder="Any specific details for the Pandit..."
                    className="w-full px-3 py-2 bg-[#F5ECE0] border border-[#DECBB3] rounded-xl focus:outline-none focus:border-[#9A5B25] resize-none"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isBooking}
                    className="w-full py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] border border-[#15803D] text-white font-extrabold text-sm shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isBooking ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Confirming Booking...</span>
                      </>
                    ) : (
                      <span>Confirm Muhurtham Booking (₹{selectedCategory.dakshina})</span>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
