"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../../context/AuthContext";
import { useSocket } from "../../context/SocketContext";
import { walletService, PaidChatPaymentRecord } from "../../services/wallet";
import { Wallet, Transaction } from "../../lib/types";
import { useLanguage } from "../../context/LanguageContext";
import {
  ArrowLeft,
  Info,
  CheckCircle,
  AlertCircle,
  Shield,
  Loader2,
} from "lucide-react";

export default function WalletPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { walletBalance: socketBalance } = useSocket();

  const { t } = useLanguage();
  const [wallet, setWallet] = useState<(Wallet & { razorpay_configured?: boolean; paid_chat_pricing?: any }) | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [chatPayments, setChatPayments] = useState<PaidChatPaymentRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const rechargeOptions = [99, 199, 499, 999, 1999, 4999];
  const [selectedAmount, setSelectedAmount] = useState<number>(rechargeOptions[1]);
  const [isProcessingPayment, setIsProcessingPayment] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.push("/login?redirect=/wallet");
    }
  }, [authLoading, isAuthenticated, router]);

  const loadWalletData = async () => {
    try {
      setIsLoading(true);
      const [walletData, txList, chatPays] = await Promise.all([
        walletService.getWallet(),
        walletService.getTransactions(50, 0),
        walletService.getChatPayments().catch(() => []),
      ]);
      setWallet(walletData);
      setTransactions(txList);
      setChatPayments(chatPays);
      if (walletData?.balance !== undefined) {
        window.dispatchEvent(new CustomEvent("astro_wallet_updated", { detail: { balance: Number(walletData.balance) } }));
      }
    } catch (err) {
      console.error("Error fetching wallet:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadWalletData();
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (typeof socketBalance === "number" && wallet) {
      setWallet((prev) => (prev ? { ...prev, balance: socketBalance } : null));
    }
  }, [socketBalance]);

  const handlePay = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsProcessingPayment(true);

    try {
      if (wallet?.razorpay_configured) {
        const order = await walletService.createRazorpayOrder(selectedAmount);
        const rzpCtor = (window as any)?.Razorpay;
        if (typeof rzpCtor === "function" && order?.key_id && order?.gateway_order_id) {
          await new Promise<void>((resolve, reject) => {
            const instance = new rzpCtor({
              key: order.key_id,
              amount: order.amount_paise,
              currency: order.currency || "INR",
              name: "Astrotime Global",
              description: "Wallet Credits Recharge",
              order_id: order.gateway_order_id,
              handler: async (resp: any) => {
                try {
                  await walletService.verifyRazorpayPayment({
                    razorpay_order_id: resp.razorpay_order_id,
                    razorpay_payment_id: resp.razorpay_payment_id,
                    razorpay_signature: resp.razorpay_signature,
                  });
                  resolve();
                } catch (e) {
                  reject(e);
                }
              },
              modal: { ondismiss: () => reject(new Error("Payment cancelled")) },
            });
            instance.open();
          });
          setSuccessMessage(`Added ₹${selectedAmount} via Razorpay!`);
          await loadWalletData();
          return;
        }
      }
      await walletService.rechargeWallet(selectedAmount);
      setSuccessMessage(`Added ₹${selectedAmount} to your wallet!`);
      await loadWalletData();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to add credits.");
    } finally {
      setIsProcessingPayment(false);
    }
  };

  const balance = wallet?.balance !== undefined ? Number(wallet.balance) : 0;

  return (
    <div className="min-h-screen bg-[#F5ECE0] text-[#3B2618] pb-24">
      <div className="max-w-md sm:max-w-xl mx-auto px-4 py-3 space-y-4">
        {/* Top App Bar */}
        <div className="flex items-center justify-between py-2">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.back()}
              className="p-2 -ml-2 rounded-full hover:bg-[#EFE3D3] text-[#3B2618] transition-colors"
            >
              <ArrowLeft className="w-6 h-6" />
            </button>
            <h1 className="text-xl font-bold text-[#3B2618]">My Wallet</h1>
          </div>
          <button
            onClick={loadWalletData}
            className="p-2 rounded-full hover:bg-[#EFE3D3] text-[#3B2618] transition-colors"
          >
            <Info className="w-5 h-5" />
          </button>
        </div>

        {/* Success Message Banner */}
        {successMessage && (
          <div className="rounded-xl bg-[#DCFCE7] border border-emerald-300 p-3 flex items-center gap-2.5 text-[#166534]">
            <CheckCircle className="w-5 h-5 flex-shrink-0 text-[#16A34A]" />
            <span className="text-sm font-semibold">{successMessage}</span>
          </div>
        )}

        {/* Error Message Banner */}
        {errorMessage && (
          <div className="rounded-xl bg-[#FEE2E2] border border-red-300 p-3 flex items-center gap-2.5 text-[#991B1B]">
            <AlertCircle className="w-5 h-5 flex-shrink-0 text-[#DC2626]" />
            <span className="text-sm font-semibold">{errorMessage}</span>
          </div>
        )}

        {/* Balance Card */}
        <div className="rounded-[20px] bg-[#FEF08A] border border-[#DECBB3] p-6 text-center shadow-xs">
          <span className="text-sm font-medium text-[#4A2C18]/80">{t("chat.wallet_bal")}</span>
          <div className="text-4xl sm:text-5xl font-bold text-[#4A2C18] tracking-tight my-2">
            {isLoading ? "..." : `₹${balance.toFixed(2)}`}
          </div>
          <div className="inline-flex items-center justify-center gap-1.5 text-xs text-[#4A2C18]/80 font-medium">
            <Shield className="w-4 h-4 text-[#16A34A]" />
            <span>
              {wallet?.razorpay_configured
                ? "Secured by Razorpay Checkout & Atomic Ledger"
                : "Secured by Astrotime Atomic Wallet Ledger"}
              {wallet?.paid_chat_pricing?.amount !== undefined
                ? ` • Chat: ₹${wallet.paid_chat_pricing.amount}/${(wallet.paid_chat_pricing.billing_unit || "per_message").replace("per_", "")}`
                : ""}
            </span>
          </div>
        </div>

        {/* Recharge Section */}
        <div className="space-y-3 pt-2">
          <h2 className="text-base font-bold text-[#3B2618]">Select Credit Pack</h2>

          <div className="grid grid-cols-3 gap-2.5">
            {rechargeOptions.map((amount) => {
              const isSelected = amount === selectedAmount;
              return (
                <button
                  key={amount}
                  type="button"
                  onClick={() => setSelectedAmount(amount)}
                  className={`py-3.5 px-2 rounded-2xl border text-center transition-all cursor-pointer ${
                    isSelected
                      ? "bg-[#FEF08A] border-[#F7C93E] shadow-xs text-[#3B2618] font-bold"
                      : "bg-[#FBF6EE] border-[#DECBB3] text-[#3B2618] hover:bg-[#EFE3D3] font-semibold"
                  }`}
                >
                  <span className="text-sm sm:text-base">₹{amount}</span>
                </button>
              );
            })}
          </div>

          <div className="pt-2">
            {isProcessingPayment ? (
              <div className="w-full h-12 rounded-xl bg-amber-50 border border-[#DECBB3] flex items-center justify-center gap-3 text-amber-800 font-semibold text-sm">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Adding Credits...</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={handlePay}
                className="w-full h-12 rounded-xl bg-[#F7C93E] hover:bg-[#FACC15] text-[#3B2618] font-bold text-sm shadow-xs hover:shadow transition-all cursor-pointer"
              >
                Add ₹{selectedAmount} to Wallet
              </button>
            )}
          </div>
        </div>

        <div className="border-b border-[#DECBB3]/60 pt-2" />

        {/* Paid Chat Charges */}
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#3B2618]">{t("wallet.chat_payments")}</h2>
            <span className="text-xs text-[#7A5E4B]">{chatPayments.length} charges</span>
          </div>
          {chatPayments.length === 0 ? (
            <div className="py-6 text-center text-[#7A5E4B] text-xs bg-[#FBF6EE] rounded-2xl border border-[#DECBB3]">
              No paid chat charges yet.
            </div>
          ) : (
            <div className="space-y-2">
              {chatPayments.slice(0, 15).map((cp) => (
                <div
                  key={cp.id}
                  className="p-3.5 bg-[#FBF6EE] rounded-2xl border border-[#DECBB3] flex items-center justify-between shadow-2xs"
                >
                  <div>
                    <h4 className="text-xs font-bold text-[#3B2618]">
                      Paid Chat ({cp.billingUnit.replace("_", " ")})
                    </h4>
                    <p className="text-[11px] text-[#7A5E4B] mt-0.5">
                      Session {cp.consultationId.slice(0, 12)} • {new Date(cp.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-extrabold text-[#3B2618]">-₹{cp.amount.toFixed(2)}</span>
                    <span className="block text-[10px] font-bold text-emerald-700">{cp.status}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Transactions */}
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#3B2618]">Recent Transactions</h2>
            <span className="text-xs text-[#7A5E4B]">{transactions.length} entries</span>
          </div>

          {transactions.length === 0 ? (
            <div className="py-12 text-center text-[#7A5E4B] text-xs">
              No recent transactions recorded.
            </div>
          ) : (
            <div className="space-y-2">
              {transactions.map((tx) => {
                const isCredit = tx.type === "credit" || (tx.type as string) === "recharge";
                return (
                  <div
                    key={tx.id}
                    className="p-3.5 bg-[#FBF6EE] rounded-2xl border border-[#DECBB3] flex items-center justify-between shadow-2xs"
                  >
                    <div>
                      <h4 className="text-sm font-bold text-[#3B2618]">{tx.purpose || tx.type}</h4>
                      <p className="text-[11px] text-[#7A5E4B] mt-0.5">
                        {new Date(tx.created_at).toLocaleDateString()} • {new Date(tx.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>

                    <div className={`text-sm font-bold ${isCredit ? "text-[#16A34A]" : "text-[#3B2618]"}`}>
                      {isCredit ? "+" : "-"}₹{Number(tx.amount).toFixed(2)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
