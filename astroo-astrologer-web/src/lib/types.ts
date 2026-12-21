export interface User {
  id: string;
  email: string | null;
  phone: string | null;
  role: 'customer' | 'astrologer' | 'admin' | 'super_admin';
  fullName?: string;
  full_name?: string;
  avatarUrl?: string;
  avatar_url?: string;
  isVerified?: boolean;
  is_verified?: boolean;
  verification_status?: 'pending' | 'approved' | 'rejected' | 'resubmit';
  verificationStatus?: 'pending' | 'approved' | 'rejected' | 'resubmit';
  astrologerProfile?: AstrologerProfile | null;
  astrologerApplication?: {
    id: string;
    application_id: string;
    status: 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED';
    rejection_reason?: string | null;
    submitted_at?: string;
    reviewed_at?: string;
    approved_at?: string;
    rejected_at?: string;
  } | null;
  created_at?: string;
}

export interface AstrologerProfile {
  id: string;
  display_name: string;
  bio?: string;
  avatar_url?: string;
  experience_years: number;
  hourly_rate: number;
  per_minute_rate: number;
  call_per_minute_rate?: number;
  is_muhurat_eligible?: boolean;
  is_chat_enabled?: boolean;
  is_call_enabled?: boolean;
  whatsapp_number?: string | null;
  business_name?: string | null;
  address?: string | null;
  location?: string | null;
  is_verified: boolean;
  verification_status: 'pending' | 'approved' | 'rejected';
  is_online: boolean;
  is_busy: boolean;
  rating: number;
  total_reviews: number;
  total_consultations: number;
  languages: string[];
  specializations: string[];
}

export interface Consultation {
  id: string;
  user_id: string;
  astrologer_id: string;
  type: 'chat' | 'call' | 'video';
  state: 'REQUESTED' | 'ACCEPTED' | 'ACTIVE' | 'IN_PROGRESS' | 'ENDED' | 'CANCELLED' | 'EXPIRED' | 'REFUNDED';
  rate_per_minute: number;
  start_time?: string | null;
  astrologer_joined_at?: string | null;
  end_time?: string | null;
  total_duration_seconds?: number;
  total_amount?: number;
  astrologer_earnings?: number;
  customer_name?: string;
  customer_avatar?: string;
  created_at: string;
}

export interface ChatMessage {
  id: string;
  _id?: string;
  consultationId: string;
  senderId: string;
  senderRole?: string;
  recipientId?: string;
  content?: string;
  text?: string;
  messageType?: string;
  type?: string;
  mediaUrl?: string;
  status?: string;
  timestamp?: string;
  createdAt?: string;
}

export interface EarningsData {
  earnings: {
    total_earned: number;
    available_balance: number;
    withdrawn_amount: number;
    pending_payout_amount: number;
  };
  commissions: Array<{
    id: string;
    gross_amount: number;
    commission_rate: number;
    platform_fee: number;
    net_payout: number;
    created_at: string;
  }>;
  payoutRequests: Array<{
    id: string;
    amount: number;
    status: 'pending' | 'processing' | 'completed' | 'rejected';
    created_at: string;
  }>;
}

export interface PayoutAccount {
  id: string;
  user_id: string;
  account_type: 'bank_account' | 'upi';
  account_holder_name: string;
  account_number_masked?: string;
  ifsc_code?: string;
  upi_id?: string;
  is_primary: boolean;
  is_verified: boolean;
  created_at: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  title: string;
  body: string;
  type: string;
  data?: any;
  is_read: boolean;
  created_at: string;
}
