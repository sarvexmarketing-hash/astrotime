import { api } from '../lib/api-client';
import { Wallet, Transaction } from '../lib/types';

export interface PaidChatPaymentRecord {
  id: string;
  consultationId: string;
  customerId: string;
  astrologerId: string;
  messageId?: string | null;
  amount: number;
  commissionAmount: number;
  vendorEarning: number;
  billingUnit: string;
  paymentMethod: string;
  status: string;
  createdAt: string;
}

export const walletService = {
  async getWallet(): Promise<Wallet & { razorpay_configured?: boolean; paid_chat_pricing?: any }> {
    const res = await api.get('/wallet');
    return res.data;
  },

  async getTransactions(limit = 50, offset = 0): Promise<Transaction[]> {
    const res = await api.get(`/wallet/transactions?limit=${limit}&offset=${offset}`);
    return res.data || [];
  },

  async getChatPayments(consultationId?: string): Promise<PaidChatPaymentRecord[]> {
    const qs = consultationId ? `?consultation_id=${encodeURIComponent(consultationId)}` : '';
    const res = await api.get(`/chat/payments${qs}`);
    return res.data || [];
  },

  async rechargeWallet(amount: number): Promise<{ wallet: Wallet; transaction: Transaction }> {
    const res = await api.post('/wallet/recharge', { amount });
    return res.data;
  },

  async createRazorpayOrder(amount: number): Promise<any> {
    const res = await api.post('/wallet/razorpay/order', { amount });
    return res.data;
  },

  async verifyRazorpayPayment(payload: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }): Promise<any> {
    const res = await api.post('/wallet/razorpay/verify', payload);
    return res.data;
  },
};
