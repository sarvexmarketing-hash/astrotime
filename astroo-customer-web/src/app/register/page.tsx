'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import {
  signUpWithEmailFirebase,
  signInWithGoogleFirebase,
  isFirebaseConfigured,
  isFirebaseFallbackError,
  getFriendlyFirebaseError,
} from '../../lib/firebase';
import { Sparkles, Phone, Mail, User, Lock, Eye, EyeOff, Loader2, AlertCircle, ShieldCheck } from 'lucide-react';

function RegisterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectUrl = searchParams.get('redirect') || '/';
  const { register, firebaseAuth } = useAuth();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignUp = async () => {
    setError(null);
    try {
      setIsLoading(true);
      if (!isFirebaseConfigured()) {
        throw new Error('Google sign-up requires Firebase configuration. Please use Email/Phone sign-up below.');
      }
      const cred = await signInWithGoogleFirebase();
      const idToken = await cred.user.getIdToken();
      await firebaseAuth(idToken);
      router.push(redirectUrl);
    } catch (err: any) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim()) {
      setError('Please enter your full name');
      return;
    }
    if (!phone.trim() && !email.trim()) {
      setError('Please provide either phone number or email address');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long');
      return;
    }

    try {
      setIsLoading(true);
      const cleanEmail = email.trim().toLowerCase();
      const cleanPhone = phone.trim() ? (phone.trim().startsWith('+') ? phone.trim() : `+91${phone.replace(/\D/g, '')}`) : undefined;

      if (cleanEmail && isFirebaseConfigured()) {
        try {
          const fbRes = await signUpWithEmailFirebase(cleanEmail, password, fullName.trim());
          await firebaseAuth(fbRes.idToken);
        } catch (fbErr: any) {
          if (!isFirebaseFallbackError(fbErr)) {
            throw new Error(getFriendlyFirebaseError(fbErr));
          }
          await register({
            fullName: fullName.trim(),
            phone: cleanPhone,
            email: cleanEmail,
            password,
          });
        }
      } else {
        await register({
          fullName: fullName.trim(),
          phone: cleanPhone,
          email: cleanEmail || undefined,
          password,
        });
      }

      router.push(redirectUrl);
    } catch (err: any) {
      setError(err.message || 'Registration failed. Please check inputs.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 py-12 bg-[#F5ECE0]">
      <div className="w-full max-w-md bg-[#FBF6EE] rounded-3xl p-8 space-y-6 border border-[#DECBB3] shadow-xl relative">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl overflow-hidden shadow-xs border border-amber-300 bg-[#FFE814]">
            <img
              src="/images/app_logo.png"
              alt="AstroTime Logo"
              className="w-full h-full object-cover scale-110"
            />
          </div>
          <h2 className="text-2xl font-bold text-[#3B2618] tracking-tight">Create Customer Account</h2>
          <p className="text-xs text-[#7A5E4B]">Join AstroTime to start your spiritual journey</p>
        </div>

        {error && (
          <div className="p-3 rounded-2xl bg-[#FEE2E2] border border-red-300 text-[#991B1B] text-xs flex items-center gap-2 font-medium">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#DC2626]" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleSignUp}
          disabled={isLoading}
          className="w-full py-3 px-4 rounded-2xl border-2 border-[#DECBB3] hover:border-[#F7C93E] bg-[#FBF6EE] hover:bg-[#EFE3D3] text-[#3B2618] font-bold text-xs sm:text-sm shadow-xs transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4 text-[#9A5B25]" />
          <span>Sign Up with Google (Firebase)</span>
        </button>

        <div className="relative flex items-center">
          <div className="flex-grow border-t border-[#DECBB3]/60"></div>
          <span className="flex-shrink mx-3 text-[11px] font-bold text-[#9C806C] uppercase tracking-wider">Or register with details</span>
          <div className="flex-grow border-t border-[#DECBB3]/60"></div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#3B2618] mb-1.5">Full Name</label>
            <div className="relative">
              <input
                type="text"
                placeholder="Aarav Sharma"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-4 py-2.5 rounded-2xl bg-[#FBF6EE] border border-[#DECBB3] text-[#3B2618] placeholder-[#9C806C] text-sm focus:outline-none focus:border-[#F7C93E] focus:ring-2 focus:ring-[#FEF08A]"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#3B2618] mb-1.5">Phone Number (Optional)</label>
            <div className="relative">
              <span className="absolute left-3.5 top-2.5 text-xs font-bold text-[#7A5E4B]">+91</span>
              <input
                type="tel"
                placeholder="9876543210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full pl-12 pr-4 py-2.5 rounded-2xl bg-[#FBF6EE] border border-[#DECBB3] text-[#3B2618] placeholder-[#9C806C] text-sm focus:outline-none focus:border-[#F7C93E] focus:ring-2 focus:ring-[#FEF08A]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#3B2618] mb-1.5">Email Address (Optional)</label>
            <div className="relative">
              <input
                type="email"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-2.5 rounded-2xl bg-[#FBF6EE] border border-[#DECBB3] text-[#3B2618] placeholder-[#9C806C] text-sm focus:outline-none focus:border-[#F7C93E] focus:ring-2 focus:ring-[#FEF08A]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#3B2618] mb-1.5">Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="Create a password (min 6 chars)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-4 pr-10 py-2.5 rounded-2xl bg-[#FBF6EE] border border-[#DECBB3] text-[#3B2618] placeholder-[#9C806C] text-sm focus:outline-none focus:border-[#F7C93E] focus:ring-2 focus:ring-[#FEF08A]"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-2.5 text-[#7A5E4B] hover:text-[#3B2618] cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3.5 rounded-full bg-[#F7C93E] hover:bg-[#FACC15] text-[#3B2618] font-bold text-sm shadow-sm hover:shadow transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {isLoading ? <Loader2 className="h-4 w-4 animate-spin text-[#3B2618]" /> : <span>Sign Up Free</span>}
          </button>
        </form>

        <div className="pt-2 flex items-center justify-center gap-1.5 text-[11px] text-[#7A5E4B]">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          <span>Secured by Firebase Authentication</span>
        </div>

        <div className="pt-3 border-t border-[#DECBB3]/60 text-center text-xs text-[#7A5E4B]">
          <span>Already registered? </span>
          <Link href={`/login?redirect=${encodeURIComponent(redirectUrl)}`} className="text-[#9A5B25] font-bold hover:underline">
            Log In
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[85vh] flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-amber-400" />
        </div>
      }
    >
      <RegisterContent />
    </Suspense>
  );
}
