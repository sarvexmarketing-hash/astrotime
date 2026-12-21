import { api } from '../lib/api-client';
import { EarningsData, AstrologerProfile } from '../lib/types';

export const astrologerService = {
  async getEarnings(): Promise<EarningsData> {
    try {
      const res = await api.get('/astrologer/earnings');
      if (res?.data) {
        const d = res.data;
        return {
          earnings: {
            total_earned: Number(d.totalNet ?? 0),
            available_balance: Number(d.availableBalance ?? 0),
            total_withdrawn: Math.max(0, Number(d.totalNet ?? 0) - Number(d.availableBalance ?? 0)),
          },
          recent_transactions: (d.recentCharges || []).map((c: any) => ({
            id: c.id,
            amount: Number(c.vendorEarning ?? c.amount ?? 0),
            gross_amount: Number(c.amount ?? 0),
            platform_fee: Number(c.commission ?? 0),
            type: 'PAID_CHAT',
            description: `Paid Chat (${c.billingUnit?.replace('_', ' ') || 'per message'})`,
            created_at: c.createdAt,
          })),
          withdrawals: d.withdrawals || [],
        } as unknown as EarningsData;
      }
    } catch {
      // Fallback to legacy endpoint if unavailable
    }
    const res = await api.get('/astrologers/me/earnings');
    return res.data;
  },

  async updateStatus(data: {
    isOnline?: boolean;
    isBusy?: boolean;
    perMinuteRate?: number;
    callPerMinuteRate?: number;
    hourlyRate?: number;
    languages?: string[];
    specializations?: string[];
    bio?: string;
    isChatEnabled?: boolean;
    isCallEnabled?: boolean;
  }): Promise<AstrologerProfile> {
    const res = await api.put('/astrologers/status', data);
    return res.data;
  },

  async updateProfile(data: {
    per_minute_rate?: number;
    call_per_minute_rate?: number;
    hourly_rate?: number;
    specializations?: string[];
    languages?: string[];
    bio?: string;
    experience_years?: number;
    whatsapp_number?: string | null;
    business_name?: string;
    address?: string;
    location?: string;
    avatar_url?: string;
    is_online?: boolean;
    is_busy?: boolean;
    is_chat_enabled?: boolean;
    is_call_enabled?: boolean;
  }): Promise<AstrologerProfile> {
    const res = await api.put('/astrologer/profile', {
      bio: data.bio,
      experience_years: data.experience_years,
      whatsapp_number: data.whatsapp_number,
      business_name: data.business_name,
      address: data.address,
      location: data.location,
      languages: data.languages,
      specializations: data.specializations,
      chat_rate: data.per_minute_rate,
      call_rate: data.call_per_minute_rate,
      is_online: data.is_online,
      is_chat_enabled: data.is_chat_enabled,
      is_call_enabled: data.is_call_enabled,
      avatar_url: data.avatar_url,
    });
    return res.data;
  },

  async toggleOnline(isOnline: boolean): Promise<AstrologerProfile> {
    const res = await api.put('/astrologers/status', { isOnline });
    return res.data;
  },

  async getMyProfile(id?: string): Promise<AstrologerProfile> {
    if (id) {
      const res = await api.get(`/astrologers/${id}`);
      return res.data;
    }
    const res = await api.get('/auth/me');
    const u = res.data;
    if (u?.astrologerProfile) {
      return {
        ...u.astrologerProfile,
        display_name: u.fullName || u.full_name || u.astrologerProfile.display_name,
        avatar_url: u.avatarUrl || u.avatar_url || u.astrologerProfile.avatar_url,
      };
    }
    return u || res;
  },

  async uploadDocument(data: { documentType: string; documentUrl: string }) {
    const res = await api.post('/astrologers/documents', data);
    return res.data;
  },
};
