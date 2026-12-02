import { api } from '../lib/api-client';
import { Wallet, Transaction } from '../lib/types';

export const walletService = {
  async getWallet(): Promise<Wallet> {
    const res = await api.get('/wallet');
    return res.data;
  },

  async getTransactions(limit = 50, offset = 0): Promise<Transaction[]> {
    const res = await api.get(`/wallet/transactions?limit=${limit}&offset=${offset}`);
    return res.data || [];
  },

  async rechargeWallet(amount: number): Promise<{ wallet: Wallet; transaction: Transaction }> {
    const res = await api.post('/wallet/recharge', { amount });
    return res.data;
  },
};
