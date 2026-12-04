"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function Footer() {
  const pathname = usePathname();

  // Hide on homepage (which has its own 1:1 FooterSection) and on admin/astrologer portals (not /astrologers)
  if (
    pathname === "/" ||
    pathname === "/admin" ||
    pathname?.startsWith("/admin/") ||
    pathname === "/astrologer" ||
    pathname?.startsWith("/astrologer/")
  ) {
    return null;
  }

  return (
    <footer className="bg-[#EFE3D3] border-t border-[#DECBB3] text-[#3B2618] py-10 px-4 transition-colors">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full overflow-hidden shadow-xs border border-amber-300 flex-shrink-0 bg-[#FFE814] flex items-center justify-center">
              <img
                src="/images/app_logo.png"
                alt="AstroTime Logo"
                className="w-full h-full object-cover scale-110"
              />
            </div>
            <div>
              <span className="text-lg font-black tracking-tight text-[#3B2618]">
                AstroTime
              </span>
              <p className="text-[10px] text-[#7A5E4B]">
                100% Private, Confidential & Verified Vedic Consultations
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-[#5A3E2B]">
            <Link href="/astrologers" className="hover:text-[#3B2618]">Astrologers</Link>
            <Link href="/kundli" className="hover:text-[#3B2618]">Free Kundli</Link>
            <Link href="/muhurat" className="hover:text-[#3B2618]">Muhurat</Link>
            <Link href="/pooja" className="hover:text-[#3B2618]">Pooja</Link>
            <Link href="/privacy" className="hover:text-[#9A5B25]">Privacy Policy</Link>
            <a href="mailto:astrotime.official999@gmail.com" className="text-[#4A2C18] hover:text-[#9A5B25] font-bold">
              Contact: astrotime.official999@gmail.com
            </a>
            <Link href="/astrologer/login" className="hover:text-amber-800 font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded-sm">Astrologer Portal</Link>
            <Link href="/admin" className="hover:text-purple-700 font-bold text-purple-900 bg-purple-100 px-2 py-0.5 rounded-sm">Admin</Link>
          </div>
        </div>

        <div className="pt-4 border-t border-[#DECBB3]/60 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#7A5E4B]">
          <p>© {new Date().getFullYear()} AstroTime. All rights reserved.</p>
          <div className="flex items-center gap-3">
            <span>Confidential & Secure</span>
            <span>•</span>
            <span>24x7 Vedic Guidance</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
