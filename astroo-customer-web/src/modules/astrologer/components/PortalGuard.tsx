'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '../context/AuthContext';
import { usersService } from '../services/users';
import AstrologerSidebar from './AstrologerSidebar';
import AstrologerHeader from './AstrologerHeader';
import GlobalCallListener from './GlobalCallListener';
import {
  Loader2,
  Clock,
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
  LogOut,
  Mail,
  Phone,
  User as UserIcon,
  FileText,
  Sparkles,
  Camera,
  Upload,
} from 'lucide-react';

interface PortalGuardProps {
  children: React.ReactNode;
}

export default function PortalGuard({ children }: PortalGuardProps) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    isAuthenticated,
    isAstrologer,
    isVerifiedAstrologer,
    verificationStatus,
    user,
    refreshUser,
    logout,
    isLoading,
  } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const photoInputRef = React.useRef<HTMLInputElement>(null);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setStatusMessage('Please select a valid image file');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        setIsUploadingPhoto(true);
        setStatusMessage(null);
        await usersService.updateProfile({ avatarUrl: reader.result as string });
        await refreshUser();
        setStatusMessage('Profile photo updated successfully!');
      } catch (err: any) {
        setStatusMessage(err.message || 'Failed to update photo');
      } finally {
        setIsUploadingPhoto(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const isAuthRoute = pathname === '/astrologer/login' || pathname === '/astrologer/register';

  useEffect(() => {
    if (!isLoading && !isAuthRoute) {
      if (!isAuthenticated || !isAstrologer) {
        const redirectParam = pathname && pathname !== '/astrologer' ? `?redirect=${encodeURIComponent(pathname)}` : '';
        router.replace(`/astrologer/login${redirectParam}`);
      }
    }
  }, [isLoading, isAuthenticated, isAstrologer, isAuthRoute, pathname, router]);

  // If viewing public auth route (Login or Register), render without sidebar/header shell
  if (isAuthRoute) {
    return <div className="min-h-screen bg-[#F5ECE0] text-[#3B2618]">{children}</div>;
  }

  // If loading or unauthenticated, show loading splash while redirecting
  if (isLoading || !isAuthenticated || !isAstrologer) {
    return (
      <div className="min-h-screen bg-[#F5ECE0] flex flex-col items-center justify-center p-6 text-center text-[#3B2618]">
        <div className="w-20 h-20 relative mb-4">
          <img
            src="/astrologer/images/app_logo.png"
            alt="AstroTime"
            className="w-full h-full rounded-2xl shadow-md object-contain"
          />
        </div>
        <h2 className="text-lg font-bold text-[#3B2618] tracking-tight">ASTROTIME</h2>
        <p className="text-xs text-[#9A5B25] font-semibold mt-1">Practitioner Portal</p>
        <div className="flex items-center gap-2 mt-6 text-xs text-[#7A5E4B]">
          <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
          <span>Verifying astrologer credentials...</span>
        </div>
      </div>
    );
  }

  // If astrologer account is NOT verified (pending admin verification or rejected), show Waiting Room
  if (!isVerifiedAstrologer) {
    const handleCheckStatus = async () => {
      try {
        setIsCheckingStatus(true);
        setStatusMessage(null);
        await refreshUser();
        setStatusMessage("Verification status checked with backend: Your application is currently under process. Once approved by the Admin team, your portal will activate immediately.");
      } catch (err: any) {
        setStatusMessage("Could not refresh status. Please try again.");
      } finally {
        setIsCheckingStatus(false);
      }
    };

    const isRejected = verificationStatus === 'rejected';

    return (
      <div className="min-h-screen bg-[#F5ECE0] text-[#3B2618] flex flex-col">
        {/* Verification Top Nav */}
        <header className="h-16 border-b border-[#DECBB3]/60 bg-[#FBF6EE]/80 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <img
              src="/astrologer/images/app_logo.png"
              alt="AstroTime"
              className="w-8 h-8 rounded-lg object-contain shadow-xs"
            />
            <div>
              <span className="font-bold text-sm tracking-tight text-[#3B2618]">ASTROTIME</span>
              <span className="block text-[10px] text-[#9A5B25] font-semibold uppercase tracking-wider">
                Practitioner Verification
              </span>
            </div>
          </div>
          <button
            onClick={() => logout()}
            className="flex items-center gap-1.5 text-xs font-semibold text-[#6F5340] hover:text-[#3B2618] px-3 py-1.5 rounded-lg border border-[#DECBB3] hover:border-[#D4BFA6] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </header>

        {/* Verification Body */}
        <main className="flex-1 max-w-2xl w-full mx-auto p-6 md:p-8 flex flex-col justify-center">
          <div className="bg-[#FBF6EE] rounded-3xl border border-[#DECBB3] shadow-sm p-6 sm:p-8 space-y-6">
            {/* Status Header */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-[#DECBB3]">
              <div className="flex items-center gap-4">
                <div
                  className={`w-14 h-14 rounded-2xl flex items-center justify-center shadow-xs ${
                    isRejected
                      ? 'bg-rose-50 border border-rose-200 text-rose-600'
                      : 'bg-amber-50 border border-[#DECBB3] text-amber-600'
                  }`}
                >
                  {isRejected ? (
                    <ShieldAlert className="w-7 h-7" />
                  ) : (
                    <Clock className="w-7 h-7 animate-pulse" />
                  )}
                </div>
                <div>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-[#3B2618] tracking-tight">
                    {isRejected ? 'Verification Needs Attention' : 'Verification Under Process'}
                  </h1>
                  <p className="text-xs text-[#7A5E4B] mt-0.5">
                    {isRejected
                      ? 'Your profile could not be verified by the admin team'
                      : 'Your application has been received and is currently under review by our Admin team'}
                  </p>
                </div>
              </div>

              <span
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider self-start sm:self-center shrink-0 ${
                  isRejected
                    ? 'bg-rose-100 text-rose-800 border border-rose-300'
                    : 'bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1.5'
                }`}
              >
                {!isRejected && <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />}
                {isRejected ? 'Verification Rejected' : 'Verification Under Process'}
              </span>
            </div>

            {/* 3-Step Verification Timeline */}
            <div className="bg-[#F5ECE0] rounded-2xl border border-[#DECBB3] p-4 sm:p-5 space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-600" />
                Verification & Activation Milestones
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* Step 1 */}
                <div className="p-3 rounded-xl bg-[#FBF6EE] border border-emerald-200 shadow-2xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider">Step 1</span>
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  </div>
                  <p className="font-bold text-xs text-[#3B2618]">Application & Login Created</p>
                  <p className="text-[11px] text-emerald-700 font-medium">✓ Credentials Active</p>
                </div>

                {/* Step 2 */}
                <div className={`p-3 rounded-xl bg-[#FBF6EE] border shadow-2xs space-y-1 ${
                  isRejected ? 'border-rose-300' : 'border-amber-300 ring-2 ring-amber-100'
                }`}>
                  <div className="flex items-center justify-between">
                    <span className={`text-[10px] font-bold uppercase tracking-wider ${
                      isRejected ? 'text-rose-800' : 'text-amber-800'
                    }`}>Step 2</span>
                    {isRejected ? (
                      <ShieldAlert className="w-4 h-4 text-rose-600" />
                    ) : (
                      <Clock className="w-4 h-4 text-amber-600 animate-spin" />
                    )}
                  </div>
                  <p className="font-bold text-xs text-[#3B2618]">KYC & Document Review</p>
                  <p className={`text-[11px] font-bold ${
                    isRejected ? 'text-rose-600' : 'text-amber-700'
                  }`}>
                    {isRejected ? 'Action Needed' : '⏳ Verification Under Process'}
                  </p>
                </div>

                {/* Step 3 */}
                <div className="p-3 rounded-xl bg-[#EFE3D3] border border-[#DECBB3] space-y-1 opacity-75">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-[#7A5E4B] uppercase tracking-wider">Step 3</span>
                    <span className="text-xs">🔒</span>
                  </div>
                  <p className="font-bold text-xs text-[#6F5340]">Portal & Live Consults</p>
                  <p className="text-[11px] text-[#7A5E4B]">Unlocks upon Admin Approval</p>
                </div>
              </div>
            </div>

            {/* Status Message / Notification */}
            {statusMessage && (
              <div className="p-3 rounded-xl bg-amber-50 border border-[#DECBB3] text-amber-800 text-xs font-medium text-center">
                {statusMessage}
              </div>
            )}

            {/* Explanation */}
            <div className="p-4 rounded-2xl bg-[#F5ECE0] border border-[#DECBB3]/80 text-xs text-[#5A3E2B] leading-relaxed space-y-2">
              <p className="font-semibold text-[#854D1E] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                Vedic Practitioner Quality & Security Guarantee
              </p>
              <p>
                To maintain authentic Vedic consultations and protect seekers across India, every astrologer, pandit, and tarot master must be verified by the AstroTime Administrative Team before live consultations, chats, and audio calls are activated.
              </p>
              <p>
                Once an administrator reviews your application in the Admin Portal, your dashboard will automatically unlock.
              </p>
            </div>

            {/* Application Summary Card */}
            <div className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#7A5E4B]">
                Application Summary
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {/* Profile Photo Display Row */}
                <div className="col-span-1 sm:col-span-2 p-3.5 rounded-2xl border border-[#DECBB3] bg-amber-50/60 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="relative w-14 h-14 rounded-2xl overflow-hidden border-2 border-amber-300 shadow-xs bg-[#FBF6EE] shrink-0">
                      {user?.avatarUrl || user?.avatar_url ? (
                        <img
                          src={user.avatarUrl || user.avatar_url}
                          alt="Practitioner Profile"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-amber-700 bg-amber-100 font-bold text-xl">
                          {(user?.fullName || user?.full_name || 'A')[0]}
                        </div>
                      )}
                    </div>
                    <div>
                      <span className="text-[10px] text-[#7A5E4B] font-medium block">Customer Portal Profile Photo</span>
                      <span className="font-bold text-xs text-[#3B2618]">
                        {user?.avatarUrl || user?.avatar_url ? 'Photo Attached & Verified' : 'No photo uploaded yet'}
                      </span>
                      <span className="text-[10px] text-amber-700 block mt-0.5 font-medium">
                        Shown to seekers across the Customer Portal
                      </span>
                    </div>
                  </div>

                  <div>
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/jpg"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={isUploadingPhoto}
                      onClick={() => photoInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-xl bg-[#FBF6EE] hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isUploadingPhoto ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Camera className="w-3.5 h-3.5 text-amber-700" />
                      )}
                      <span>{user?.avatarUrl || user?.avatar_url ? 'Change Photo' : 'Upload Photo'}</span>
                    </button>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-[#DECBB3] bg-[#EFE3D3]/60 flex items-center gap-2.5">
                  <UserIcon className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  <div>
                    <span className="text-[10px] text-[#9C806C] block font-medium">Practitioner Name</span>
                    <span className="font-semibold text-[#3B2618]">
                      {user?.fullName || user?.full_name || 'Astrologer'}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-[#DECBB3] bg-[#EFE3D3]/60 flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  <div>
                    <span className="text-[10px] text-[#9C806C] block font-medium">Registered Phone</span>
                    <span className="font-semibold text-[#3B2618]">{user?.phone || '—'}</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-[#DECBB3] bg-[#EFE3D3]/60 flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  <div>
                    <span className="text-[10px] text-[#9C806C] block font-medium">Registered Email</span>
                    <span className="font-semibold text-[#3B2618]">{user?.email || '—'}</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-[#DECBB3] bg-[#EFE3D3]/60 flex items-center gap-2.5">
                  <FileText className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  <div>
                    <span className="text-[10px] text-[#9C806C] block font-medium">Application ID</span>
                    <span className="font-mono font-bold text-[#3B2618]">
                      {user?.astrologerApplication?.application_id || (user?.id ? `AW-${user.id.slice(0, 8).toUpperCase()}` : 'AW-ASTRO-PENDING')}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-[#DECBB3] bg-[#EFE3D3]/60 flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  <div>
                    <span className="text-[10px] text-[#9C806C] block font-medium">Verification Status</span>
                    <span className="font-bold text-amber-700">
                      {isRejected ? 'Rejected' : 'Verification Under Process'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
              <button
                type="button"
                onClick={handleCheckStatus}
                disabled={isCheckingStatus}
                className="w-full sm:flex-1 h-12 rounded-xl bg-[#FDE047] hover:bg-[#FACC15] text-[#3B2618] font-bold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isCheckingStatus ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                <span>Check Verification Status</span>
              </button>

              <button
                type="button"
                onClick={() => logout()}
                className="w-full sm:w-auto px-5 h-12 rounded-xl border border-[#DECBB3] text-[#5A3E2B] hover:bg-[#EAD9C3] font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Log Out</span>
              </button>
            </div>

            <p className="text-[11px] text-[#9C806C] text-center">
              Need assistance with your verification? Contact our support desk at{' '}
              <a href="mailto:astrotime.official999@gmail.com" className="text-amber-700 font-semibold underline">
                astrotime.official999@gmail.com
              </a>
            </p>
          </div>
        </main>
      </div>
    );
  }

  // User is fully authenticated and verified as astrologer - render full portal shell
  return (
    <div className="min-h-screen flex antialiased bg-[#F5ECE0] text-[#3B2618]">
      {/* Desktop Persistent Sidebar */}
      <div className="hidden lg:block">
        <AstrologerSidebar />
      </div>

      {/* Mobile Drawer */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={() => setIsMobileMenuOpen(false)}
          />
          <div className="relative z-10">
            <AstrologerSidebar onClose={() => setIsMobileMenuOpen(false)} />
          </div>
        </div>
      )}

      {/* Main Application Area */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-y-auto bg-[#F5ECE0]">
        <AstrologerHeader onMenuToggle={() => setIsMobileMenuOpen(!isMobileMenuOpen)} />
        <main className="flex-1 p-4 sm:p-6 lg:p-8 bg-[#F5ECE0] text-[#3B2618]">
          {children}
        </main>
      </div>

      <GlobalCallListener />
    </div>
  );
}
