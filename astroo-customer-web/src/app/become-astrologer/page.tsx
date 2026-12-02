"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Sparkles, ArrowRight, ShieldCheck } from "lucide-react"

export default function BecomeAstrologerRedirectPage() {
  const router = useRouter()

  useEffect(() => {
    // Redirect to astrologer registration portal
    router.replace("/astrologer/register");
  }, [router])

  return (
    <div className="min-h-screen bg-[#F5ECE0] flex flex-col items-center justify-center p-6 text-center">
      <div className="max-w-md bg-[#FBF6EE] p-8 rounded-3xl border border-[#DECBB3] shadow-sm space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center mx-auto">
          <Sparkles className="w-8 h-8 text-amber-600" />
        </div>
        <h1 className="text-xl font-bold text-[#3B2618]">Become an AstroTime Astrologer</h1>
        <p className="text-xs text-[#6F5340] leading-relaxed">
          Redirecting to our secure astrologer registration and verification portal...
        </p>
        <div className="pt-2">
          <Link
            href="/astrologer/register"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F7C93E] hover:bg-[#FACC15] text-[#3B2618] border border-[#EAB308] font-bold text-xs shadow-xs transition-colors"
          >
            <span>Proceed to Application</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  )
}
