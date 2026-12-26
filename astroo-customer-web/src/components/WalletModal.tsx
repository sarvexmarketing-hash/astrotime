'use client';

import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { openRazorpayCheckout } from '../lib/razorpay-checkout';
import { walletService } from '../services/wallet';
import { X, Wallet as WalletIcon, CheckCircle2, ShieldCheck, Zap, Loader2, AlertCircle } from 'lucide-react';

interface WalletModalProps {
  currentBalance: number;
  onClose: () => void;
  onSuccess: (newBalance: number) => void;
  suggestedAmount?: number;
}

export default function WalletModal({
  currentBalance,
  onClose,
  onSuccess,
  suggestedAmount,
}: WalletModalProps) {
  const { user } = useAuth();
  const [selectedAmount, setSelectedAmount] = useState<number>(suggestedAmount || 250);
  const [customAmount, setCustomAmount] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [cancelNotice, setCancelNotice] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);

  const rechargePacks = [100, 250, 500, 1000, 2500];

  const effectiveAmount = customAmount ? parseFloat(customAmount) || 0 : selectedAmount;

  const handleRecharge = async () => {
    if (!effectiveAmount || effectiveAmount < 1) {
      setError('Please enter a recharge amount of at least ₹1');
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      setCancelNotice(null);

      const outcome = await openRazorpayCheckout({
        orderInput: {
          purpose: 'WALLET_RECHARGE',
          pack_amount: effectiveAmount,
          currency: 'INR',
          customer_name: user?.fullName || (user as any)?.full_name || 'Astrotime Seeker',
          customer_email: user?.email || undefined,
          customer_phone: user?.phone || undefined,
        },
        description: `Wallet Recharge (₹${effectiveAmount})`,
        prefill: {
          name: user?.fullName || (user as any)?.full_name || '',
          email: user?.email || '',
          contact: user?.phone || '',
        },
        notes: { purpose: 'WALLET_RECHARGE' },
      });

      if (outcome.status === 'dismissed') {
        setCancelNotice('Payment cancelled. You can try again whenever ready.');
        return;
      }

      let nextBalance =
        typeof outcome.verification.wallet_balance === 'number'
          ? outcome.verification.wallet_balance
          : currentBalance + effectiveAmount;

      try {
        const refreshed = await walletService.getWallet();
        if (typeof refreshed?.balance === 'number') {
          nextBalance = Number(refreshed.balance);
        }
      } catch {
        // use verified response balance
      }

      setIsSuccess(true);
      setTimeout(() => {
        onSuccess(nextBalance);
      }, 900);
    } catch (err: any) {
      setError(err?.message || 'Could not complete Razorpay payment');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in">
      <div className="relative w-full max-w-lg rounded-3xl border border-[#DECBB3] bg-[#FBF6EE] p-6 sm:p-7 shadow-2xl">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-[#7A5E4B] hover:text-[#3B2618] rounded-full hover:bg-[#EFE3D3] transition-colors cursor-pointer"
          aria-label="Close"
        >
          <X className="h-5 w-5" />
        </button>

        {isSuccess ? (
          <div className="py-8 text-center space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D] border border-emerald-300">
              <CheckCircle2 className="h-10 w-10" />
            </div>
            <h3 className="text-xl font-bold text-[#3B2618]">Credits Added!</h3>
            <p className="text-sm text-[#7A5E4B]">
              ₹{effectiveAmount} has been verified and added to your AstroTime wallet.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[#FEF08A] text-[#9A5B25] border border-[#DECBB3] flex items-center justify-center shadow-2xs flex-shrink-0">
                <WalletIcon className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#3B2618]">Add AstroTime Wallet Credits</h3>
                <p className="text-xs text-[#7A5E4B] mt-0.5">
                  Current Balance:{' '}
                  <span className="font-bold text-[#4A2C18] bg-[#FEF08A] px-2 py-0.5 rounded-full border border-[#F7C93E] ml-1">
                    ₹{currentBalance.toFixed(2)}
                  </span>
                </p>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-2xl bg-[#FEE2E2] border border-red-300 text-[#991B1B] text-xs flex items-center gap-2 font-medium">
                <AlertCircle className="h-4 w-4 shrink-0 text-[#DC2626]" />
                <span>{error}</span>
              </div>
            )}

            {cancelNotice && (
              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-300 text-[#92400E] text-xs font-medium">
                {cancelNotice}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#3B2618] mb-2">
                Select Credit Pack
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {rechargePacks.map((amount) => {
                  const isSelected = selectedAmount === amount && !customAmount;
                  return (
                    <button
                      key={amount}
                      type="button"
                      onClick={() => {
                        setSelectedAmount(amount);
                        setCustomAmount('');
                      }}
                      className={`py-3 px-3 rounded-2xl border text-center transition-all cursor-pointer ${
                        isSelected
                          ? 'border-2 border-[#F7C93E] bg-[#FEF08A] shadow-xs text-[#4A2C18] font-bold scale-[1.02]'
                          : 'border border-[#DECBB3] bg-[#FBF6EE] hover:bg-[#EFE3D3] hover:border-[#F7C93E] text-[#3B2618] font-semibold'
                      }`}
                    >
                      <div className="font-bold text-base sm:text-lg">
                        ₹{amount}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#3B2618] mb-1.5">
                Or Enter Custom Amount
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-2.5 text-[#7A5E4B] font-bold text-sm">₹</span>
                <input
                  type="number"
                  placeholder="e.g. 750"
                  value={customAmount}
                  onChange={(e) => {
                    setCustomAmount(e.target.value);
                    setSelectedAmount(0);
                  }}
                  className="w-full pl-8 pr-4 py-2.5 rounded-2xl bg-[#FBF6EE] border border-[#DECBB3] text-[#3B2618] placeholder-[#9C806C] text-sm focus:outline-none focus:border-[#F7C93E] focus:ring-2 focus:ring-[#FEF08A]"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-[#7A5E4B] pt-1 font-medium">
              <ShieldCheck className="h-4 w-4 text-[#16A34A] shrink-0" />
              <span>Secured by Razorpay Standard Web Checkout (UPI, Cards, NetBanking)</span>
            </div>

            <button
              onClick={handleRecharge}
              disabled={isLoading || !effectiveAmount || effectiveAmount < 1}
              className="w-full py-3.5 rounded-full bg-[#F7C93E] hover:bg-[#FACC15] text-[#3B2618] font-bold text-sm shadow-sm hover:shadow transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-[#3B2618]" />
                  <span>Opening Razorpay Checkout...</span>
                </>
              ) : (
                <>
                  <Zap className="h-4 w-4 fill-current text-[#3B2618]" />
                  <span>Pay ₹{effectiveAmount || 0} via Razorpay</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
