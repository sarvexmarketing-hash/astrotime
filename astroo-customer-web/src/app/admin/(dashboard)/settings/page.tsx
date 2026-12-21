"use client"

import { useEffect, useState } from "react"
import { Input } from "@/modules/admin/components/ui/input"
import { Button } from "@/modules/admin/components/ui/button"
import { toast } from "sonner"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/modules/admin/components/ui/card"
import { Label } from "@/modules/admin/components/ui/label"
import { api } from "@/modules/admin/lib/api-client"
import { IndianRupee, MessageCircle, Smartphone, Loader2 } from "lucide-react"

export default function SettingsPage() {
  const [loading, setLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)

  // Paid Chat Config (₹1 default, configurable)
  const [chatPrice, setChatPrice] = useState("1")
  const [billingUnit, setBillingUnit] = useState<"per_message" | "per_minute" | "per_session">("per_message")
  const [commissionPercent, setCommissionPercent] = useState("20")
  const [paidChatEnabled, setPaidChatEnabled] = useState(true)

  // Store WhatsApp Business Config
  const [storeWhatsApp, setStoreWhatsApp] = useState("")
  const [storeWhatsAppMessage, setStoreWhatsAppMessage] = useState(
    "Hello, I am interested in your astrology services on Astrotime Global."
  )

  // Download App Store URLs
  const [androidUrl, setAndroidUrl] = useState("")
  const [iosUrl, setIosUrl] = useState("")

  useEffect(() => {
    api
      .get("/admin/platform-config")
      .then((res) => {
        const d = res?.data || {}
        if (d.paid_chat_pricing) {
          setChatPrice(String(d.paid_chat_pricing.amount ?? 1))
          setBillingUnit(d.paid_chat_pricing.billing_unit || "per_message")
          setCommissionPercent(String(Math.round((Number(d.paid_chat_pricing.commission_rate ?? 0.2)) * 100)))
          setPaidChatEnabled(d.paid_chat_pricing.enabled !== false)
        }
        if (d.store_whatsapp) {
          setStoreWhatsApp(d.store_whatsapp.whatsapp_number || "")
          if (d.store_whatsapp.default_message) {
            setStoreWhatsAppMessage(d.store_whatsapp.default_message)
          }
        }
        if (d.app_downloads) {
          setAndroidUrl(d.app_downloads.android_url || "")
          setIosUrl(d.app_downloads.ios_url || "")
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const handleSave = async () => {
    try {
      setIsSaving(true)
      const amt = Math.max(0, Number(chatPrice) || 0)
      const comm = Math.min(50, Math.max(0, Number(commissionPercent) || 0)) / 100
      const res = await api.put("/admin/platform-config", {
        paid_chat_pricing: {
          amount: amt,
          currency: "INR",
          billing_unit: billingUnit,
          commission_rate: comm,
          enabled: paidChatEnabled,
        },
        store_whatsapp: {
          whatsapp_number: storeWhatsApp.trim(),
          default_message: storeWhatsAppMessage.trim(),
        },
        app_downloads: {
          android_url: androidUrl.trim(),
          ios_url: iosUrl.trim(),
        },
      })
      if (res?.success) {
        toast.success("Platform Configuration Saved", {
          description: `Paid chat (₹${amt} / ${billingUnit.replace("_", " ")}), Store WhatsApp & App Download links updated.`,
        })
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to save platform configuration")
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Platform Settings</h1>
        <p className="text-muted-foreground">
          Configure live Paid Chat pricing (₹1), Store WhatsApp number, and Mobile App Store download URLs without code edits.
        </p>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-8">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading live configuration...
        </div>
      ) : (
        <div className="space-y-6">
          {/* 1. Paid Chat Pricing (₹1) */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <IndianRupee className="h-5 w-5 text-amber-600" />
                Paid Chat Pricing & Commission
              </CardTitle>
              <CardDescription>
                Configure the per-unit customer chat charge (default ₹1 per message) and platform commission share.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="chat-price">Chat Price (₹ INR)</Label>
                <Input
                  id="chat-price"
                  type="number"
                  step="0.5"
                  min="0"
                  value={chatPrice}
                  onChange={(e) => setChatPrice(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="billing-unit">Billing Unit</Label>
                <select
                  id="billing-unit"
                  value={billingUnit}
                  onChange={(e) => setBillingUnit(e.target.value as any)}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="per_message">Per Message (₹{chatPrice || 1}/msg)</option>
                  <option value="per_minute">Per Minute (₹{chatPrice || 1}/min)</option>
                  <option value="per_session">Per Session (₹{chatPrice || 1}/session)</option>
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="commission-pct">Platform Commission (%)</Label>
                <Input
                  id="commission-pct"
                  type="number"
                  min="0"
                  max="50"
                  value={commissionPercent}
                  onChange={(e) => setCommissionPercent(e.target.value)}
                />
              </div>

              <div className="md:col-span-3 flex items-center gap-2.5 pt-1">
                <input
                  id="paid-chat-enabled"
                  type="checkbox"
                  checked={paidChatEnabled}
                  onChange={(e) => setPaidChatEnabled(e.target.checked)}
                  className="h-4 w-4 accent-amber-600"
                />
                <Label htmlFor="paid-chat-enabled" className="cursor-pointer">
                  Enable Paid Chat Billing across Customer Web & Mobile Apps
                </Label>
              </div>
            </CardContent>
          </Card>

          {/* 2. Store WhatsApp Integration */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageCircle className="h-5 w-5 text-emerald-600" />
                AstroStore Floating WhatsApp Configuration
              </CardTitle>
              <CardDescription>
                Configure the WhatsApp Business number displayed as the floating chat button on AstroStore and Online Pooja pages.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2 max-w-md">
                <Label htmlFor="store-wa">Store WhatsApp Number (with country code, e.g. +919876543210)</Label>
                <Input
                  id="store-wa"
                  placeholder="+919876543210"
                  value={storeWhatsApp}
                  onChange={(e) => setStoreWhatsApp(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="store-wa-msg">Prefilled Customer WhatsApp Message</Label>
                <Input
                  id="store-wa-msg"
                  value={storeWhatsAppMessage}
                  onChange={(e) => setStoreWhatsAppMessage(e.target.value)}
                />
              </div>
            </CardContent>
          </Card>

          {/* 3. Mobile App Store URLs */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Smartphone className="h-5 w-5 text-blue-600" />
                Download App Links (Google Play & Apple App Store)
              </CardTitle>
              <CardDescription>
                Leave a store URL blank to automatically show a &ldquo;Coming Soon&rdquo; notice to website visitors.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="android-url">Android Google Play URL</Label>
                <Input
                  id="android-url"
                  placeholder="https://play.google.com/store/apps/details?id=..."
                  value={androidUrl}
                  onChange={(e) => setAndroidUrl(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ios-url">iOS Apple App Store URL</Label>
                <Input
                  id="ios-url"
                  placeholder="https://apps.apple.com/app/..."
                  value={iosUrl}
                  onChange={(e) => setIosUrl(e.target.value)}
                />
              </div>
            </CardContent>
            <CardFooter className="border-t px-6 py-4 bg-muted/20">
              <Button onClick={handleSave} disabled={isSaving}>
                {isSaving ? "Saving..." : "Save All Platform Settings"}
              </Button>
            </CardFooter>
          </Card>
        </div>
      )}
    </div>
  )
}
