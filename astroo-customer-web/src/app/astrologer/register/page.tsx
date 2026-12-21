"use client";

import React, { useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { applicationsService } from "@/modules/astrologer/services/applications";
import { clearToken, setToken } from "@/modules/astrologer/lib/api-client";
import { useAuth } from "@/modules/astrologer/context/AuthContext";
import {
  ArrowLeft,
  Loader2,
  Lock,
  Mail,
  Phone,
  User,
  ShieldCheck,
  Camera,
  Upload,
  Sparkles,
  CheckCircle2,
  Copy,
  Clock,
  Award,
  Video,
  FileCheck,
  X,
  FileText,
  MapPin,
  Calendar,
  CreditCard,
  Landmark,
} from "lucide-react";

const EXPERTISE_OPTIONS = [
  "Vedic Astrology",
  "Numerology",
  "Face Reading",
  "Palmistry",
  "Vastu Shastra",
  "Prashna Astrology",
  "Horoscope / Jathakam Analysis",
  "Muhurtham",
  "Other",
];

const LANGUAGE_OPTIONS = [
  "Telugu",
  "English",
  "Hindi",
  "Tamil",
  "Kannada",
  "Other",
];

export default function AstrologerRegisterPage() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const certInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  // Form State
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [address, setAddress] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string>("");

  // Skills
  const [selectedSkills, setSelectedSkills] = useState<string[]>(["Vedic Astrology"]);
  const [otherSkill, setOtherSkill] = useState("");

  // Languages
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>(["Telugu", "English"]);
  const [otherLanguage, setOtherLanguage] = useState("");

  // Professional Verification
  const [yearsOfExperience, setYearsOfExperience] = useState<string>("5");
  const [bio, setBio] = useState("");
  const [specializations, setSpecializations] = useState("");
  const [consultationExperience, setConsultationExperience] = useState("");
  const [location, setLocation] = useState("");
  const [introVideo, setIntroVideo] = useState("");

  // Documents & Mandatory KYC
  const [aadhaarNumber, setAadhaarNumber] = useState("");
  const [panNumber, setPanNumber] = useState("");
  const [certificates, setCertificates] = useState<Array<{ name: string; documentName: string; dataUrl: string }>>([]);
  const [documents, setDocuments] = useState<Array<{ name: string; documentName: string; dataUrl: string }>>([]);

  // Mandatory Bank Details
  const [bankName, setBankName] = useState("");
  const [accountHolderName, setAccountHolderName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifscCode, setIfscCode] = useState("");
  const [upiId, setUpiId] = useState("");

  // Declaration
  const [isConfirmed, setIsConfirmed] = useState(false);

  // UI Flow State
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedData, setSubmittedData] = useState<{
    applicationId: string;
    submittedAt: string;
    status: string;
    fullName: string;
    displayName: string;
    email: string;
  } | null>(null);

  const [copiedId, setCopiedId] = useState(false);

  // Client-side image compression to prevent payload limits and mobile timeout
  const compressImage = (file: File, maxWidth = 1200, maxHeight = 1200, quality = 0.85): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          let { width, height } = img;
          if (width > maxWidth || height > maxHeight) {
            if (width > height) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            } else {
              width = Math.round((width * maxHeight) / height);
              height = maxHeight;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(event.target?.result as string);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.onerror = () => resolve(event.target?.result as string);
        img.src = event.target?.result as string;
      };
      reader.onerror = (error) => reject(error);
      reader.readAsDataURL(file);
    });
  };

  // Handle Photo Upload
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setErrorMessage("Please upload a valid image file (.jpg, .jpeg, .png, .webp)");
      return;
    }

    try {
      setErrorMessage(null);
      const compressed = await compressImage(file, 1024, 1024, 0.85);
      setAvatarUrl(compressed);
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setAvatarUrl(reader.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const readFileAsDataUrl = async (file: File): Promise<string> => {
    if (file.type.startsWith("image/")) {
      try {
        return await compressImage(file, 1600, 1600, 0.82);
      } catch {
        // Fallback to raw FileReader below
      }
    }
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") resolve(reader.result);
        else reject(new Error("Failed to read file"));
      };
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.readAsDataURL(file);
    });
  };

  // Handle Certificate Upload
  const handleCertUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    for (const file of Array.from(files)) {
      if (file.size > 15 * 1024 * 1024) {
        setErrorMessage(`Certificate "${file.name}" exceeds 15MB limit`);
        continue;
      }
      try {
        const dataUrl = await readFileAsDataUrl(file);
        setCertificates((prev) => [
          ...prev,
          { name: file.name, documentName: file.name.replace(/\.[^.]+$/, ""), dataUrl },
        ]);
      } catch {
        setErrorMessage(`Failed to read certificate "${file.name}"`);
      }
    }
    e.target.value = "";
  };

  // Handle Mandatory KYC Document Upload
  const handleDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    for (const file of Array.from(files)) {
      if (file.size > 15 * 1024 * 1024) {
        setErrorMessage(`Document "${file.name}" exceeds 15MB limit`);
        continue;
      }
      try {
        const dataUrl = await readFileAsDataUrl(file);
        setDocuments((prev) => [...prev, { name: file.name, documentName: "", dataUrl }]);
      } catch {
        setErrorMessage(`Failed to read document "${file.name}"`);
      }
    }
    e.target.value = "";
  };

  const toggleSkill = (skill: string) => {
    setSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    );
  };

  const toggleLanguage = (lang: string) => {
    setSelectedLanguages((prev) =>
      prev.includes(lang) ? prev.filter((l) => l !== lang) : [...prev, lang]
    );
  };

  const handleCopyApplicationId = () => {
    if (submittedData?.applicationId) {
      navigator.clipboard.writeText(submittedData.applicationId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    // Validation
    if (!fullName.trim()) {
      setErrorMessage("Please enter your legal full name as on government ID");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (!phone.trim()) {
      setErrorMessage("Please provide a valid contact mobile number");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (!email.trim() || !email.includes("@")) {
      setErrorMessage("Please enter a valid email address");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (!password || password.trim().length < 6) {
      setErrorMessage("Please create a password (at least 6 characters) for logging in after approval");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (!avatarUrl) {
      setErrorMessage("Profile photo is required. Please upload a clear practitioner portrait.");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (!displayName.trim()) {
      setErrorMessage("Display name in app is required (e.g. Astro Ravi)");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (selectedSkills.length === 0) {
      setErrorMessage("Please select at least one area of expertise");
      return;
    }

    if (selectedSkills.includes("Other") && !otherSkill.trim()) {
      setErrorMessage("Please specify your other expertise");
      return;
    }

    if (selectedLanguages.length === 0) {
      setErrorMessage("Please select at least one consultation language");
      return;
    }

    if (selectedLanguages.includes("Other") && !otherLanguage.trim()) {
      setErrorMessage("Please specify your other language");
      return;
    }

    // Mandatory Aadhaar, PAN, Document Names & Bank Details validation
    const cleanAadhaar = aadhaarNumber.replace(/[\s-]+/g, "");
    if (!/^\d{12}$/.test(cleanAadhaar)) {
      setErrorMessage("Please enter a valid 12-digit Aadhaar number (mandatory)");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const cleanPan = panNumber.trim().toUpperCase();
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)) {
      setErrorMessage("Please enter a valid 10-character PAN number, e.g. ABCDE1234F (mandatory)");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (documents.length === 0) {
      setErrorMessage("Please upload at least one KYC document (Aadhaar Card / PAN Card) and fill its document name");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    for (let i = 0; i < documents.length; i++) {
      if (!documents[i].documentName.trim()) {
        setErrorMessage(`Please fill the mandatory Document Name for uploaded file "${documents[i].name}"`);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
    }

    if (!bankName.trim()) {
      setErrorMessage("Bank Name is mandatory");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (!accountHolderName.trim()) {
      setErrorMessage("Bank Account Holder Name is mandatory");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const cleanAccNum = accountNumber.replace(/\s+/g, "");
    if (!/^\d{6,20}$/.test(cleanAccNum)) {
      setErrorMessage("Please enter a valid Bank Account Number (6-20 digits, mandatory)");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const cleanIfsc = ifscCode.trim().toUpperCase();
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
      setErrorMessage("Please enter a valid 11-character IFSC Code, e.g. SBIN0001234 (mandatory)");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (!isConfirmed) {
      setErrorMessage("You must accept the confirmation declaration before submitting");
      return;
    }

    try {
      setIsLoading(true);

      const cleanPhone = phone.trim().startsWith("+") ? phone.trim() : `+91${phone.replace(/\D/g, "")}`;
      const rawWa = whatsappNumber.trim();
      const cleanWa = rawWa
        ? rawWa.startsWith("+")
          ? rawWa
          : `+91${rawWa.replace(/\D/g, "")}`
        : undefined;

      const res = await applicationsService.submitApplication({
        fullName: fullName.trim(),
        phone: cleanPhone,
        whatsappNumber: cleanWa,
        businessName: businessName.trim() || undefined,
        address: address.trim() || undefined,
        email: email.trim().toLowerCase(),
        profilePhoto: avatarUrl,
        displayName: displayName.trim(),
        skills: selectedSkills,
        otherSkill: selectedSkills.includes("Other") ? otherSkill.trim() : undefined,
        languages: selectedLanguages,
        otherLanguage: selectedLanguages.includes("Other") ? otherLanguage.trim() : undefined,
        yearsOfExperience: Number(yearsOfExperience) || 0,
        bio: bio.trim(),
        specializations: specializations.trim() || undefined,
        consultationExperience: consultationExperience.trim() || undefined,
        location: location.trim() || undefined,
        introVideo: introVideo.trim() || undefined,
        certificates: certificates.map((c) => c.dataUrl),
        certificateNames: certificates.map((c) => c.documentName.trim() || c.name),
        documents: documents.map((d) => d.dataUrl),
        documentNames: documents.map((d) => d.documentName.trim()),
        aadhaarNumber: cleanAadhaar,
        panNumber: cleanPan,
        bankName: bankName.trim(),
        accountHolderName: accountHolderName.trim(),
        accountNumber: cleanAccNum,
        ifscCode: cleanIfsc,
        upiId: upiId.trim() || undefined,
        isConfirmed: true,
        password: password.trim() || undefined,
      });

      if (res.accessToken && res.status === "APPROVED") {
        setToken(res.accessToken);
        if (typeof window !== "undefined" && res.refreshToken) {
          localStorage.setItem("astro_refresh_token", res.refreshToken);
        }
        try {
          await refreshUser();
        } catch {
          // ignore
        }
      } else {
        clearToken();
      }

      setSubmittedData({
        applicationId: res.applicationId,
        submittedAt: res.submittedAt || new Date().toISOString(),
        status: res.status || "SUBMITTED",
        fullName: fullName.trim(),
        displayName: displayName.trim(),
        email: email.trim(),
      });

      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) {
      console.error("Verification application error:", err);
      setErrorMessage(err.message || "Failed to submit application. Please check your network and inputs.");
    } finally {
      setIsLoading(false);
    }
  };

  // =========================================================================
  // CONFIRMATION VIEW (When Application is Submitted)
  // =========================================================================
  if (submittedData) {
    return (
      <div className="min-h-screen bg-linear-to-b from-[#FFFDF7] via-[#FFFBEB] to-[#FEF3C7] py-12 px-4 sm:px-6 flex items-center justify-center">
        <div className="max-w-xl w-full bg-[#FBF6EE] rounded-3xl border border-[#DECBB3] shadow-xl p-8 sm:p-10 text-center space-y-6">
          {/* Animated Gold Ring & Icon */}
          <div className="relative mx-auto w-24 h-24 rounded-full bg-gradient-to-tr from-amber-400 to-amber-200 flex items-center justify-center shadow-lg shadow-amber-200/50">
            <div className="w-20 h-20 rounded-full bg-[#FBF6EE] flex items-center justify-center">
              <CheckCircle2 className="w-12 h-12 text-emerald-600" />
            </div>
            <div className="absolute -top-1 -right-1 bg-amber-500 rounded-full p-1.5 text-white">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>

          <div>
            <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-[#4A2C18] border border-amber-300 mb-2">
              Verification Under Process
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#3B2618] tracking-tight">
              Application Submitted Successfully!
            </h1>
            <p className="text-sm text-[#6F5340] mt-2 leading-relaxed">
              Your astrologer account and credentials have been created. Your profile and KYC verification documents are now <strong>under review</strong> by the AstroTime administration team.
            </p>
          </div>

          {/* Application Details Summary Card */}
          <div className="bg-[#F5ECE0] rounded-2xl border border-[#DECBB3] p-5 text-left space-y-3 shadow-2xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#DECBB3]">
              <span className="text-xs text-[#7A5E4B] font-medium">Application ID</span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-bold text-sm text-amber-900 bg-amber-50 px-2 py-0.5 rounded border border-[#DECBB3]">
                  {submittedData.applicationId}
                </span>
                <button
                  type="button"
                  onClick={handleCopyApplicationId}
                  className="p-1 text-[#9C806C] hover:text-[#5A3E2B] transition-colors"
                  title="Copy ID"
                >
                  <Copy className="w-4 h-4" />
                </button>
                {copiedId && <span className="text-[10px] text-emerald-600 font-bold">Copied!</span>}
              </div>
            </div>

            <div className="flex items-center justify-between py-1">
              <span className="text-xs text-[#7A5E4B] font-medium">Practitioner Name</span>
              <span className="text-xs font-bold text-[#3B2618]">{submittedData.fullName}</span>
            </div>

            <div className="flex items-center justify-between py-1">
              <span className="text-xs text-[#7A5E4B] font-medium">Display Name in App</span>
              <span className="text-xs font-bold text-amber-800">{submittedData.displayName}</span>
            </div>

            <div className="flex items-center justify-between py-1">
              <span className="text-xs text-[#7A5E4B] font-medium">Submission Date</span>
              <span className="text-xs text-[#5A3E2B] font-medium">
                {new Date(submittedData.submittedAt).toLocaleDateString("en-IN", {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#DECBB3]">
              <span className="text-xs text-[#7A5E4B] font-medium">Current Status</span>
              <span className="flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                <Clock className="w-3.5 h-3.5 text-amber-700 animate-pulse" />
                <span>Verification Under Process</span>
              </span>
            </div>
          </div>

          {/* Compliance Notice */}
          <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 text-left text-xs text-blue-900 leading-relaxed flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <p>
              <strong>Verification Policy:</strong> Your application has been sent to the AstroTime Admin Portal for verification. Once an administrator approves your application, you can log in using your registered email (<strong>{submittedData.email}</strong>) and password.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              href="/login"
              className="w-full sm:flex-1 py-3 px-5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 text-zinc-950 font-bold text-xs shadow-md shadow-amber-200 transition-all flex items-center justify-center gap-2"
            >
              <span>Go to Astrologer Login</span>
              <span className="text-[10px] bg-amber-200/90 text-amber-950 px-2 py-0.5 rounded-full font-black">Pending Admin Approval</span>
            </Link>
          </div>

          <p className="text-[11px] text-[#9C806C] text-center">
            Need assistance with your application? Contact our team at{' '}
            <a href="mailto:astrotime.official999@gmail.com" className="text-amber-700 font-semibold underline">
              astrotime.official999@gmail.com
            </a>
          </p>
        </div>
      </div>
    );
  }

  // =========================================================================
  // MAIN REGISTRATION FORM VIEW
  // =========================================================================
  return (
    <div className="min-h-screen bg-gradient-to-b from-[#FFFDF7] via-[#FFFBEB] to-[#FEF3C7] py-10 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-8">
        {/* Back Link */}
        <div>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 text-xs font-bold text-[#6F5340] hover:text-[#3B2618] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Already applied? Go to Astrologer Login</span>
          </Link>
        </div>

        {/* Header Title & Subtitle */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold shadow-2xs">
            <Sparkles className="w-3.5 h-3.5 text-amber-700" />
            <span>Astrologer Verification & Onboarding</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#3B2618] tracking-tight">
            Become an AstroTime Astrologer
          </h1>
          <p className="text-sm sm:text-base text-[#6F5340] max-w-xl mx-auto leading-relaxed">
            Join AstroTime and connect with clients looking for trusted astrology and spiritual guidance.
          </p>
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-300 text-rose-800 text-xs font-medium flex items-center gap-2 shadow-xs">
            <X className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Registration Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* ===================================================================== */}
          {/* 1. BASIC INFORMATION                                                  */}
          {/* ===================================================================== */}
          <div className="bg-[#FBF6EE] rounded-3xl border border-[#DECBB3] p-6 sm:p-8 shadow-xs space-y-6">
            <div className="flex items-center gap-3 pb-3 border-b border-[#DECBB3]">
              <div className="w-9 h-9 rounded-2xl bg-amber-100 flex items-center justify-center text-amber-800 font-bold text-sm">
                1
              </div>
              <div>
                <h2 className="text-base font-bold text-[#3B2618]">Basic Information</h2>
                <p className="text-xs text-[#7A5E4B]">Your personal identity and public practitioner portrait</p>
              </div>
            </div>

            {/* Profile Photo Upload */}
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
              <div className="relative w-28 h-28 rounded-3xl overflow-hidden border-2 border-amber-300 bg-amber-50 shrink-0 shadow-xs flex items-center justify-center">
                {avatarUrl ? (
                  <img src={avatarUrl} alt="Practitioner Preview" className="w-full h-full object-cover" />
                ) : (
                  <div className="flex flex-col items-center justify-center text-amber-700 text-center p-2">
                    <Camera className="w-7 h-7 text-amber-600" />
                    <span className="text-[10px] font-bold mt-1">Photo *</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute inset-0 bg-black/40 hover:bg-black/60 text-white flex flex-col items-center justify-center opacity-0 hover:opacity-100 transition-opacity cursor-pointer text-[10px] font-bold gap-1"
                >
                  <Upload className="w-4 h-4" />
                  <span>Change</span>
                </button>
              </div>

              <div className="flex-1 space-y-2 text-center sm:text-left">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/jpg"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-[#4A2C18] border border-amber-300 font-bold text-xs transition-colors inline-flex items-center gap-2 cursor-pointer shadow-xs"
                >
                  <Camera className="w-4 h-4 text-amber-700" />
                  <span>Upload Profile Photo *</span>
                </button>
                <p className="text-xs text-[#7A5E4B] leading-tight">
                  Upload a clear portrait photo. This image will be shown on your astrologer card and call screens on the Seeker Portal once approved (.jpg or .png, max 5MB).
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Full Name */}
              <div>
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">
                  Full Name (as on Government ID) <span className="text-red-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <User className="w-4 h-4 text-[#9C806C] absolute left-3.5" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Ramesh Chandra Sharma"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#DECBB3] text-xs text-[#3B2618] focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                    required
                  />
                </div>
              </div>

              {/* Display Name in App */}
              <div>
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">
                  Display Name in App <span className="text-red-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <Sparkles className="w-4 h-4 text-amber-500 absolute left-3.5" />
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Astro Ravi, Acharya Ramesh"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#DECBB3] text-xs text-[#3B2618] focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                    required
                  />
                </div>
                <p className="text-[11px] text-[#9C806C] mt-1">This name will be publicly visible to seekers.</p>
              </div>

              {/* Mobile Number */}
              <div>
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">
                  Mobile Number (with WhatsApp/SMS) <span className="text-red-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-xs font-bold text-[#7A5E4B]">+91</span>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9876543210"
                    className="w-full h-11 pl-12 pr-4 rounded-xl border border-[#DECBB3] text-xs text-[#3B2618] focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                    required
                  />
                </div>
              </div>

              {/* Email ID */}
              <div>
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">
                  Email ID <span className="text-red-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <Mail className="w-4 h-4 text-[#9C806C] absolute left-3.5" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="astrologer@example.com"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#DECBB3] text-xs text-[#3B2618] focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                    required
                  />
                </div>
              </div>

              {/* Independent WhatsApp Number */}
              <div>
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">
                  WhatsApp Number (for direct seeker inquiries)
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-xs font-bold text-[#0F766E]">WA</span>
                  <input
                    type="tel"
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    placeholder="+919876543210"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#DECBB3] text-xs text-[#3B2618] focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                  />
                </div>
                <p className="text-[11px] text-[#9C806C] mt-1">
                  Optional: shown as a direct WhatsApp button on your public vendor profile.
                </p>
              </div>

              {/* Business / Shop Name */}
              <div>
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">
                  Business / Jyotish Kendra Name
                </label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Sri Gayatri Jyotish Kendra"
                  className="w-full h-11 px-4 rounded-xl border border-[#DECBB3] text-xs text-[#3B2618] focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                />
              </div>

              {/* Password for Astrologer Portal */}
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">
                  Create Astrologer Portal Password <span className="text-red-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <Lock className="w-4 h-4 text-[#9C806C] absolute left-3.5" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a secure password (min 6 characters)"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#DECBB3] text-xs text-[#3B2618] focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                    required
                    minLength={6}
                  />
                </div>
                <p className="text-[11px] text-[#9C806C] mt-1">
                  Used to access your Astrologer Command Center after application approval.
                </p>
              </div>
            </div>
          </div>

          {/* ===================================================================== */}
          {/* 2. ASTROLOGY SKILLS / EXPERTISE                                       */}
          {/* ===================================================================== */}
          <div className="bg-[#FBF6EE] rounded-3xl border border-[#DECBB3] p-6 sm:p-8 shadow-xs space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-[#DECBB3]">
              <div className="w-9 h-9 rounded-2xl bg-amber-100 flex items-center justify-center text-amber-800 font-bold text-sm">
                2
              </div>
              <div>
                <h2 className="text-base font-bold text-[#3B2618]">Your Areas of Expertise</h2>
                <p className="text-xs text-[#7A5E4B]">Select all astrology and spiritual domains you practice (multi-select)</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-2">
              {EXPERTISE_OPTIONS.map((skill) => {
                const isSelected = selectedSkills.includes(skill);
                return (
                  <button
                    key={skill}
                    type="button"
                    onClick={() => toggleSkill(skill)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                      isSelected
                        ? "bg-amber-100 text-amber-900 border-2 border-amber-400 shadow-xs scale-102"
                        : "bg-[#EFE3D3] text-[#6F5340] border border-[#DECBB3] hover:border-amber-300"
                    }`}
                  >
                    {isSelected ? (
                      <CheckCircle2 className="w-4 h-4 text-amber-700 fill-amber-300" />
                    ) : (
                      <div className="w-4 h-4 rounded-full border border-[#D4BFA6]" />
                    )}
                    <span>{skill}</span>
                  </button>
                );
              })}
            </div>

            {/* Other Expertise Text Input */}
            {selectedSkills.includes("Other") && (
              <div className="pt-2 animate-in fade-in duration-200">
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">
                  Please specify your expertise <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={otherSkill}
                  onChange={(e) => setOtherSkill(e.target.value)}
                  placeholder="e.g. Nadi Astrology, KP System, Lal Kitab, Gemology"
                  className="w-full h-11 px-4 rounded-xl border border-[#DECBB3] text-xs text-[#3B2618] focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                  required
                />
              </div>
            )}
          </div>

          {/* ===================================================================== */}
          {/* 3. LANGUAGES                                                          */}
          {/* ===================================================================== */}
          <div className="bg-[#FBF6EE] rounded-3xl border border-[#DECBB3] p-6 sm:p-8 shadow-xs space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-[#DECBB3]">
              <div className="w-9 h-9 rounded-2xl bg-amber-100 flex items-center justify-center text-amber-800 font-bold text-sm">
                3
              </div>
              <div>
                <h2 className="text-base font-bold text-[#3B2618]">Languages You Are Comfortable With</h2>
                <p className="text-xs text-[#7A5E4B]">Languages in which you can conduct live audio and chat consultations</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-2">
              {LANGUAGE_OPTIONS.map((lang) => {
                const isSelected = selectedLanguages.includes(lang);
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => toggleLanguage(lang)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                      isSelected
                        ? "bg-amber-100 text-amber-900 border-2 border-amber-400 shadow-xs scale-102"
                        : "bg-[#EFE3D3] text-[#6F5340] border border-[#DECBB3] hover:border-amber-300"
                    }`}
                  >
                    {isSelected ? (
                      <CheckCircle2 className="w-4 h-4 text-amber-700 fill-amber-300" />
                    ) : (
                      <div className="w-4 h-4 rounded-full border border-[#D4BFA6]" />
                    )}
                    <span>{lang}</span>
                  </button>
                );
              })}
            </div>

            {/* Other Language Text Input */}
            {selectedLanguages.includes("Other") && (
              <div className="pt-2 animate-in fade-in duration-200">
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">
                  Please specify language <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={otherLanguage}
                  onChange={(e) => setOtherLanguage(e.target.value)}
                  placeholder="e.g. Malayalam, Marathi, Bengali, Sanskrit"
                  className="w-full h-11 px-4 rounded-xl border border-[#DECBB3] text-xs text-[#3B2618] focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                  required
                />
              </div>
            )}
          </div>

          {/* ===================================================================== */}
          {/* 4. PROFESSIONAL VERIFICATION                                          */}
          {/* ===================================================================== */}
          <div className="bg-[#FBF6EE] rounded-3xl border border-[#DECBB3] p-6 sm:p-8 shadow-xs space-y-5">
            <div className="flex items-center gap-3 pb-3 border-b border-[#DECBB3]">
              <div className="w-9 h-9 rounded-2xl bg-amber-100 flex items-center justify-center text-amber-800 font-bold text-sm">
                4
              </div>
              <div>
                <h2 className="text-base font-bold text-[#3B2618]">Professional Verification</h2>
                <p className="text-xs text-[#7A5E4B]">Share your consultation background, experience and credentials</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Years of Experience */}
              <div>
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">
                  Years of Experience <span className="text-red-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <Calendar className="w-4 h-4 text-[#9C806C] absolute left-3.5" />
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={yearsOfExperience}
                    onChange={(e) => setYearsOfExperience(e.target.value)}
                    placeholder="e.g. 8"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#DECBB3] text-xs text-[#3B2618] focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                    required
                  />
                </div>
              </div>

              {/* Current Location */}
              <div>
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">
                  Current Location (City, State)
                </label>
                <div className="relative flex items-center">
                  <MapPin className="w-4 h-4 text-[#9C806C] absolute left-3.5" />
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Hyderabad, Telangana"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#DECBB3] text-xs text-[#3B2618] focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                  />
                </div>
              </div>

              {/* Shop / Consultation Address */}
              <div>
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">
                  Full Shop / Consultation Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, Area, Landmark, PIN Code"
                  className="w-full h-11 px-4 rounded-xl border border-[#DECBB3] text-xs text-[#3B2618] focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                />
              </div>

              {/* Specializations */}
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">
                  Specializations / Focus Areas
                </label>
                <input
                  type="text"
                  value={specializations}
                  onChange={(e) => setSpecializations(e.target.value)}
                  placeholder="e.g. Marriage Matching, Career Guidance, Business Growth, Gemstone Remedies"
                  className="w-full h-11 px-4 rounded-xl border border-[#DECBB3] text-xs text-[#3B2618] focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                />
              </div>

              {/* Professional Bio / About You */}
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">
                  Professional Bio / About You <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={4}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Describe your background, lineage/parampara, study of astrological scriptures, and consultation philosophy..."
                  className="w-full p-4 rounded-xl border border-[#DECBB3] text-xs text-[#3B2618] focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                  required
                />
                <p className="text-[11px] text-[#9C806C] mt-1">This bio will be displayed on your verified practitioner profile.</p>
              </div>

              {/* Consultation Experience */}
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">
                  Consultation Experience (Clients served, past platforms, ashram work)
                </label>
                <textarea
                  rows={2}
                  value={consultationExperience}
                  onChange={(e) => setConsultationExperience(e.target.value)}
                  placeholder="e.g. Over 5,000+ Kundli consultations conducted across temple trust camps and private consultations..."
                  className="w-full p-4 rounded-xl border border-[#DECBB3] text-xs text-[#3B2618] focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                />
              </div>

              {/* Optional Intro Video Link */}
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">
                  Optional Introduction Video URL (YouTube, Drive, or Loom link)
                </label>
                <div className="relative flex items-center">
                  <Video className="w-4 h-4 text-[#9C806C] absolute left-3.5" />
                  <input
                    type="url"
                    value={introVideo}
                    onChange={(e) => setIntroVideo(e.target.value)}
                    placeholder="https://youtube.com/watch?v=..."
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#DECBB3] text-xs text-[#3B2618] focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                  />
                </div>
              </div>

              {/* Optional Certificates Upload */}
              <div className="sm:col-span-2 space-y-2">
                <label className="block text-xs font-semibold text-[#3B2618]">
                  Optional Certificates / Awards / Gurukul Credentials
                </label>
                <input
                  ref={certInputRef}
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,application/pdf"
                  onChange={handleCertUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => certInputRef.current?.click()}
                  className="px-4 py-2 rounded-xl bg-[#EFE3D3] hover:bg-[#EAD9C3] border border-[#D4BFA6] text-xs font-bold text-[#5A3E2B] flex items-center gap-2 cursor-pointer"
                >
                  <Award className="w-4 h-4 text-amber-600" />
                  <span>Upload Certificates (PDF / Images)</span>
                </button>
                {certificates.length > 0 && (
                  <div className="space-y-2 pt-2">
                    {certificates.map((cert, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 rounded-xl bg-amber-50/70 border border-[#DECBB3]"
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <FileCheck className="w-4 h-4 text-amber-600 shrink-0" />
                          <span className="truncate text-[11px] font-medium text-amber-900">{cert.name}</span>
                        </div>
                        <input
                          type="text"
                          value={cert.documentName}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCertificates((prev) =>
                              prev.map((c, i) => (i === idx ? { ...c, documentName: val } : c))
                            );
                          }}
                          placeholder="Certificate Title (e.g. Jyotish Acharya)"
                          className="h-8 px-2.5 rounded-lg border border-amber-300 bg-[#FBF6EE] text-xs text-[#3B2618] focus:outline-none focus:border-amber-500 sm:w-56"
                        />
                        <button
                          type="button"
                          onClick={() => setCertificates((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-[#9C806C] hover:text-red-500 self-end sm:self-center p-1"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ===================================================================== */}
          {/* 5. IDENTITY & KYC DOCUMENTS (MANDATORY)                               */}
          {/* ===================================================================== */}
          <div className="bg-[#FBF6EE] rounded-3xl border border-[#DECBB3] p-6 sm:p-8 shadow-xs space-y-5">
            <div className="flex items-center gap-3 pb-3 border-b border-[#DECBB3]">
              <div className="w-9 h-9 rounded-2xl bg-amber-100 flex items-center justify-center text-amber-800 font-bold text-sm">
                5
              </div>
              <div>
                <h2 className="text-base font-bold text-[#3B2618]">Identity &amp; KYC Verification <span className="text-red-500">*</span></h2>
                <p className="text-xs text-[#7A5E4B]">Mandatory government ID numbers and named KYC documents</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Aadhaar Number */}
              <div>
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">
                  Aadhaar Number <span className="text-red-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <CreditCard className="w-4 h-4 text-[#9C806C] absolute left-3.5" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={14}
                    value={aadhaarNumber}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, "").slice(0, 12);
                      const formatted = digits.replace(/(\d{4})(?=\d)/g, "$1 ");
                      setAadhaarNumber(formatted);
                    }}
                    placeholder="1234 5678 9012"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#DECBB3] text-xs font-mono text-[#3B2618] focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                    required
                  />
                </div>
                <p className="text-[11px] text-[#9C806C] mt-1">12-digit Aadhaar Card number</p>
              </div>

              {/* PAN Number */}
              <div>
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">
                  PAN Card Number <span className="text-red-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <CreditCard className="w-4 h-4 text-[#9C806C] absolute left-3.5" />
                  <input
                    type="text"
                    maxLength={10}
                    value={panNumber}
                    onChange={(e) => setPanNumber(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))}
                    placeholder="ABCDE1234F"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#DECBB3] text-xs font-mono uppercase text-[#3B2618] focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                    required
                  />
                </div>
                <p className="text-[11px] text-[#9C806C] mt-1">10-character PAN (e.g. ABCDE1234F)</p>
              </div>

              {/* Mandatory KYC Documents Upload + Document Names */}
              <div className="sm:col-span-2 space-y-2.5 pt-1">
                <label className="block text-xs font-semibold text-[#3B2618]">
                  KYC Documents &amp; Document Names (Aadhaar Card / PAN Card) <span className="text-red-500">*</span>
                </label>
                <p className="text-[11px] text-[#7A5E4B]">
                  Upload your Aadhaar and PAN card scans/PDFs and enter the mandatory Document Name for each file.
                </p>
                <input
                  ref={docInputRef}
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={handleDocUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => docInputRef.current?.click()}
                  className="px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-xs font-bold text-amber-950 flex items-center gap-2 cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-amber-700" />
                  <span>Upload Aadhaar / PAN / KYC Documents (PDF / Images)</span>
                </button>

                {documents.length > 0 && (
                  <div className="space-y-2.5 pt-2">
                    {documents.map((doc, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-[#EFE3D3] border border-[#DECBB3] space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <FileCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span className="truncate text-xs font-semibold text-[#3B2618]">{doc.name}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setDocuments((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-[#9C806C] hover:text-red-500 p-1"
                            title="Remove document"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                          <label className="text-[11px] font-bold text-[#5A3E2B] shrink-0">
                            Document Name <span className="text-red-500">*</span>:
                          </label>
                          <input
                            type="text"
                            required
                            value={doc.documentName}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDocuments((prev) =>
                                prev.map((d, i) => (i === idx ? { ...d, documentName: val } : d))
                              );
                            }}
                            placeholder="e.g. Aadhaar Card, PAN Card, Bank Passbook"
                            className="flex-1 h-9 px-3 rounded-lg border border-[#D4BFA6] bg-[#FBF6EE] text-xs text-[#3B2618] focus:outline-none focus:border-amber-500"
                          />
                          <div className="flex gap-1 flex-wrap">
                            {["Aadhaar Card", "PAN Card", "Bank Passbook"].map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => {
                                  setDocuments((prev) =>
                                    prev.map((d, i) => (i === idx ? { ...d, documentName: preset } : d))
                                  );
                                }}
                                className="px-2 py-1 rounded-md text-[10px] font-semibold bg-amber-100 hover:bg-amber-200 text-amber-900 cursor-pointer"
                              >
                                {preset}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ===================================================================== */}
          {/* 6. BANK DETAILS FOR SETTLEMENT (MANDATORY)                            */}
          {/* ===================================================================== */}
          <div className="bg-[#FBF6EE] rounded-3xl border border-[#DECBB3] p-6 sm:p-8 shadow-xs space-y-5">
            <div className="flex items-center gap-3 pb-3 border-b border-[#DECBB3]">
              <div className="w-9 h-9 rounded-2xl bg-amber-100 flex items-center justify-center text-amber-800 font-bold text-sm">
                6
              </div>
              <div>
                <h2 className="text-base font-bold text-[#3B2618]">Bank Account Details <span className="text-red-500">*</span></h2>
                <p className="text-xs text-[#7A5E4B]">Mandatory payout bank account for your consultation earnings</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Bank Name */}
              <div>
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">
                  Bank Name <span className="text-red-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <Landmark className="w-4 h-4 text-[#9C806C] absolute left-3.5" />
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g. State Bank of India, HDFC Bank"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#DECBB3] text-xs text-[#3B2618] focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                    required
                  />
                </div>
              </div>

              {/* Account Holder Name */}
              <div>
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">
                  Account Holder Name <span className="text-red-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <User className="w-4 h-4 text-[#9C806C] absolute left-3.5" />
                  <input
                    type="text"
                    value={accountHolderName}
                    onChange={(e) => setAccountHolderName(e.target.value)}
                    placeholder="Exact name as on bank passbook"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#DECBB3] text-xs text-[#3B2618] focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                    required
                  />
                </div>
              </div>

              {/* Account Number */}
              <div>
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">
                  Account Number <span className="text-red-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <CreditCard className="w-4 h-4 text-[#9C806C] absolute left-3.5" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={20}
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, "").slice(0, 20))}
                    placeholder="Enter 9-18 digit account number"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#DECBB3] text-xs font-mono text-[#3B2618] focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                    required
                  />
                </div>
              </div>

              {/* IFSC Code */}
              <div>
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">
                  IFSC Code <span className="text-red-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <Landmark className="w-4 h-4 text-[#9C806C] absolute left-3.5" />
                  <input
                    type="text"
                    maxLength={11}
                    value={ifscCode}
                    onChange={(e) => setIfscCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 11))}
                    placeholder="e.g. SBIN0001234"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#DECBB3] text-xs font-mono uppercase text-[#3B2618] focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                    required
                  />
                </div>
                <p className="text-[11px] text-[#9C806C] mt-1">11-character IFSC (e.g. HDFC0001234)</p>
              </div>

              {/* Optional UPI ID */}
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#3B2618] mb-1">
                  Optional UPI ID (for quick settlements)
                </label>
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="e.g. yourname@okicici"
                  className="w-full h-11 px-4 rounded-xl border border-[#DECBB3] text-xs text-[#3B2618] focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                />
              </div>
            </div>

            {/* Declaration Checkbox */}
            <div className="pt-4 border-t border-[#DECBB3]">
              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isConfirmed}
                  onChange={(e) => setIsConfirmed(e.target.checked)}
                  className="w-4 h-4 rounded mt-0.5 text-amber-600 focus:ring-amber-500 border-[#D4BFA6]"
                  required
                />
                <span className="text-xs text-[#5A3E2B] leading-snug">
                  <strong>I confirm that all KYC, Aadhaar, PAN, bank account, and professional details provided by me are accurate and complete.</strong> I agree to undergo practitioner credential verification and abide by AstroTime's ethical consultation standards.
                </span>
              </label>
            </div>
          </div>

          {/* ===================================================================== */}
          {/* 7. SUBMIT APPLICATION CTA                                             */}
          {/* ===================================================================== */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={isLoading}
              className="w-full h-14 rounded-2xl bg-red-600 hover:bg-red-700 active:bg-red-800 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[#FBF6EE] text-white font-black text-sm tracking-wide shadow-lg shadow-red-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-red-600"
            >
              {isLoading ? (
                <div className="flex items-center gap-2">
                  <Loader2 className="w-5 h-5 animate-spin text-white" />
                  <span>Submitting Verification Application...</span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-white" />
                  <span>Apply for Verification</span>
                </div>
              )}
            </button>
            <p className="text-[11px] text-[#7A5E4B] text-center mt-2.5">
              🔒 Submitting this form creates a verification application in SUBMITTED status. Your profile will become publicly visible on AstroTime upon Admin approval.
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
