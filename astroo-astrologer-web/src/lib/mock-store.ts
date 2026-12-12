import {
  AstrologerProfile,
  ChatMessage,
  Consultation,
  EarningsData,
  PayoutAccount,
  User,
  AppNotification,
} from './types';

const STORAGE_KEY = 'astrotime_astrologer_standalone_v1';

interface AstrologerDemoState {
  user: User;
  profile: AstrologerProfile;
  earnings: EarningsData;
  payoutAccounts: PayoutAccount[];
  consultations: Consultation[];
  messagesByConsultation: Record<string, ChatMessage[]>;
  notifications: AppNotification[];
  applications: Record<string, any>;
}

function createInitialState(): AstrologerDemoState {
  const now = new Date().toISOString();
  const profile: AstrologerProfile = {
    id: 'deecc343-302f-41a2-8aa0-d2a5509dc1bd',
    display_name: 'Pt. Javed Sayed',
    bio: 'Senior Vedic Astrologer, Vastu Expert & Kundli Specialist with deep planetary analysis expertise.',
    avatar_url: '',
    experience_years: 12,
    hourly_rate: 1500,
    per_minute_rate: 25,
    call_per_minute_rate: 35,
    is_muhurat_eligible: true,
    is_chat_enabled: true,
    is_call_enabled: true,
    is_verified: true,
    verification_status: 'approved',
    is_online: true,
    is_busy: false,
    rating: 5.0,
    total_reviews: 420,
    total_consultations: 1250,
    languages: ['English', 'Hindi', 'Urdu'],
    specializations: ['Vedic', 'Kundli', 'Numerology', 'Career & Wealth'],
  };

  const user: User = {
    id: profile.id,
    email: 'astrologer.javed@astrotime.it.com',
    phone: '+919800000001',
    role: 'astrologer',
    fullName: 'Pt. Javed Sayed',
    full_name: 'Pt. Javed Sayed',
    avatarUrl: '',
    isVerified: true,
    is_verified: true,
    verification_status: 'approved',
    astrologerProfile: profile,
    astrologerApplication: {
      id: 'app-001',
      application_id: 'APP-2026-001',
      status: 'APPROVED',
      submitted_at: now,
      approved_at: now,
    },
  };

  return {
    user,
    profile,
    earnings: {
      earnings: {
        total_earned: 48500,
        available_balance: 14200,
        withdrawn_amount: 34300,
        pending_payout_amount: 0,
      },
      commissions: [
        {
          id: 'comm-1',
          gross_amount: 500,
          commission_rate: 0.2,
          platform_fee: 100,
          net_payout: 400,
          created_at: new Date(Date.now() - 3600000 * 3).toISOString(),
        },
        {
          id: 'comm-2',
          gross_amount: 750,
          commission_rate: 0.2,
          platform_fee: 150,
          net_payout: 600,
          created_at: new Date(Date.now() - 86400000).toISOString(),
        },
      ],
      payoutRequests: [
        {
          id: 'pay-1',
          amount: 10000,
          status: 'completed',
          created_at: new Date(Date.now() - 86400000 * 5).toISOString(),
        },
      ],
    },
    payoutAccounts: [
      {
        id: 'acc-1',
        user_id: user.id,
        account_type: 'upi',
        account_holder_name: 'Pt. Javed Sayed',
        upi_id: 'javed.astro@upi',
        is_primary: true,
        is_verified: true,
        created_at: now,
      },
    ],
    consultations: [
      {
        id: 'cons-req-001',
        user_id: 'seeker-101',
        astrologer_id: user.id,
        type: 'chat',
        state: 'REQUESTED',
        rate_per_minute: 25,
        customer_name: 'Priya Sharma',
        created_at: new Date(Date.now() - 120000).toISOString(),
      },
      {
        id: 'cons-done-001',
        user_id: 'seeker-102',
        astrologer_id: user.id,
        type: 'call',
        state: 'ENDED',
        rate_per_minute: 35,
        total_duration_seconds: 600,
        total_amount: 350,
        astrologer_earnings: 280,
        customer_name: 'Rahul Verma',
        created_at: new Date(Date.now() - 3600000 * 4).toISOString(),
      },
      {
        id: 'cons-done-002',
        user_id: 'seeker-103',
        astrologer_id: user.id,
        type: 'chat',
        state: 'ENDED',
        rate_per_minute: 25,
        total_duration_seconds: 480,
        total_amount: 200,
        astrologer_earnings: 160,
        customer_name: 'Ananya Iyer',
        created_at: new Date(Date.now() - 86400000).toISOString(),
      },
    ],
    messagesByConsultation: {
      'cons-req-001': [
        {
          id: 'm-init-1',
          consultationId: 'cons-req-001',
          senderId: 'seeker-101',
          senderRole: 'customer',
          content: 'Namaste Acharya ji, I wanted to ask about my upcoming job switch in 2027.',
          messageType: 'text',
          createdAt: new Date(Date.now() - 60000).toISOString(),
        },
      ],
    },
    notifications: [
      {
        id: 'anotif-1',
        user_id: user.id,
        title: 'New Chat Consultation Request',
        body: 'Priya Sharma is waiting to connect with you for a Vedic Astrology chat.',
        type: 'consultation',
        is_read: false,
        created_at: now,
      },
      {
        id: 'anotif-2',
        user_id: user.id,
        title: 'Profile Verified',
        body: 'Your AstroTime Partner profile is verified and active in standalone demo mode.',
        type: 'system',
        is_read: true,
        created_at: new Date(Date.now() - 86400000).toISOString(),
      },
    ],
    applications: {},
  };
}

function loadState(): AstrologerDemoState {
  if (typeof window === 'undefined') return createInitialState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as AstrologerDemoState;
  } catch {
    // ignore
  }
  const initial = createInitialState();
  saveState(initial);
  return initial;
}

function saveState(state: AstrologerDemoState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export async function handleMockRequest(endpoint: string, options: RequestInit = {}): Promise<any> {
  const method = (options.method || 'GET').toUpperCase();
  const cleanUrl = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const [pathPart, queryPart] = cleanUrl.split('?');
  const params = new URLSearchParams(queryPart || '');
  let body: any = {};
  if (options.body && typeof options.body === 'string') {
    try {
      body = JSON.parse(options.body);
    } catch {
      body = {};
    }
  }

  const state = loadState();

  const normalizeApiUrl = (raw?: string): string | null => {
    const trimmed = (raw || '').trim();
    if (!trimmed) return null;
    const withProto = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : trimmed.startsWith('localhost') || trimmed.startsWith('127.0.0.1')
      ? `http://${trimmed}`
      : `https://${trimmed}`;
    return withProto.replace(/\/+$/, '').replace(/\/api\/v1$/i, '');
  };

  const apiBase =
    normalizeApiUrl(process.env.NEXT_PUBLIC_API_URL) ||
    normalizeApiUrl(process.env.NEXT_PUBLIC_CHAT_API_URL) ||
    'http://localhost:5005';

  // ── AUTH (Backed by Shared Bridge / Railway Backend — requires Admin verification + Email/Password) ──
  if (pathPart === '/auth/login' && method === 'POST') {
    const res = await fetch(`${apiBase}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(payload?.detail || payload?.message || 'Invalid email or password.');
    }
    if (payload?.data?.user) {
      state.user = payload.data.user;
      if (payload.data.user.astrologerProfile) {
        state.profile = { ...state.profile, ...payload.data.user.astrologerProfile };
      }
      saveState(state);
    }
    return payload;
  }

  if (pathPart === '/auth/register' && method === 'POST') {
    throw new Error('Astrologers must submit a verification application first and wait for Admin approval before signing in.');
  }

  if (pathPart === '/auth/me' && method === 'GET') {
    const headersObj = (options.headers as Record<string, string>) || {};
    const authHeader = headersObj.Authorization || headersObj.authorization || '';
    const res = await fetch(`${apiBase}/auth/me`, {
      method: 'GET',
      headers: authHeader ? { Authorization: authHeader } : {},
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(payload?.detail || payload?.message || 'Not authenticated');
    }
    if (payload?.data) {
      state.user = payload.data;
      if (payload.data.astrologerProfile) {
        state.profile = { ...state.profile, ...payload.data.astrologerProfile };
      }
      saveState(state);
    }
    return payload;
  }

  if (pathPart === '/auth/logout' && method === 'POST') {
    const headersObj = (options.headers as Record<string, string>) || {};
    const authHeader = headersObj.Authorization || headersObj.authorization || '';
    await fetch(`${apiBase}/auth/logout`, {
      method: 'POST',
      headers: authHeader ? { Authorization: authHeader } : {},
    }).catch(() => null);
    return { success: true, data: null };
  }

  // ── ASTROLOGER PROFILE & EARNINGS ───────────────────────────────────────
  if (pathPart === '/astrologers/me/earnings' && method === 'GET') {
    return { success: true, data: state.earnings };
  }

  if (pathPart === '/astrologers/status' && method === 'PUT') {
    state.profile = {
      ...state.profile,
      is_online: body.isOnline ?? state.profile.is_online,
      is_busy: body.isBusy ?? state.profile.is_busy,
      per_minute_rate: body.perMinuteRate ?? state.profile.per_minute_rate,
      call_per_minute_rate: body.callPerMinuteRate ?? state.profile.call_per_minute_rate,
      hourly_rate: body.hourlyRate ?? state.profile.hourly_rate,
      languages: body.languages ?? state.profile.languages,
      specializations: body.specializations ?? state.profile.specializations,
      bio: body.bio ?? state.profile.bio,
      is_chat_enabled: body.isChatEnabled ?? state.profile.is_chat_enabled,
      is_call_enabled: body.isCallEnabled ?? state.profile.is_call_enabled,
    };
    state.user.astrologerProfile = state.profile;
    saveState(state);
    return { success: true, data: state.profile };
  }

  if (pathPart === '/astrologers/documents' && method === 'POST') {
    return { success: true, data: { uploaded: true } };
  }

  if (pathPart.startsWith('/astrologers/') && method === 'GET') {
    return { success: true, data: state.profile };
  }

  // ── APPLICATIONS (Submitted to Admin Portal via Shared Bridge as SUBMITTED) ──
  if (pathPart === '/astrologer-applications' && method === 'POST') {
    const res = await fetch(`${apiBase}/astrologer-applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(payload?.detail || payload?.message || 'Failed to submit verification application.');
    }
    if (payload?.data?.applicationId) {
      state.applications[payload.data.applicationId] = payload.data;
      saveState(state);
    }
    return payload;
  }

  if (pathPart.startsWith('/astrologer-applications/status/') && method === 'GET') {
    const appId = pathPart.replace('/astrologer-applications/status/', '');
    const res = await fetch(`${apiBase}/astrologer-applications/status/${encodeURIComponent(appId)}`, {
      method: 'GET',
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(payload?.detail || payload?.message || 'Application not found');
    }
    return payload;
  }

  // ── CONSULTATIONS & CHAT (Shared Real-Time Bridge) ─────────────────────
  if (
    typeof window !== 'undefined' &&
    (pathPart.startsWith('/consultations') || pathPart.startsWith('/chat/'))
  ) {
    const bridgeBase =
      normalizeApiUrl(process.env.NEXT_PUBLIC_CHAT_API_URL) ||
      normalizeApiUrl(process.env.NEXT_PUBLIC_API_URL) ||
      'http://localhost:5005';
    try {
      const resp = await fetch(`${bridgeBase}${cleanUrl}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-Actor-Role': 'astrologer',
          'X-Actor-Id': state.user.id,
          'X-Actor-Name': state.user.fullName || state.profile.display_name || 'Astrologer',
        },
        body: method === 'GET' || method === 'HEAD' ? undefined : options.body,
      });
      if (resp.ok) {
        return await resp.json();
      }
    } catch {
      // Fall back to local mock store below if local chat bridge is offline
    }
  }

  // ── CONSULTATIONS & CHAT ────────────────────────────────────────────────
  if (pathPart === '/consultations/history' && method === 'GET') {
    const filterState = params.get('state');
    const list = filterState
      ? state.consultations.filter((c) => c.state === filterState)
      : state.consultations;
    return { success: true, data: list };
  }

  if (pathPart.match(/^\/consultations\/[^/]+\/accept$/) && method === 'POST') {
    const id = pathPart.split('/')[2];
    const cons = state.consultations.find((c) => c.id === id);
    if (cons) {
      cons.state = 'ACTIVE';
      cons.astrologer_joined_at = new Date().toISOString();
      cons.start_time = new Date().toISOString();
      saveState(state);
    }
    return { success: true, data: cons || state.consultations[0] };
  }

  if (pathPart.match(/^\/consultations\/[^/]+\/end$/) && method === 'POST') {
    const id = pathPart.split('/')[2];
    const cons = state.consultations.find((c) => c.id === id);
    if (cons) {
      cons.state = 'ENDED';
      cons.end_time = new Date().toISOString();
      const mins = Math.max(1, Math.ceil(Number(body.durationSeconds || 60) / 60));
      const gross = mins * Number(cons.rate_per_minute || 25);
      cons.total_amount = gross;
      cons.astrologer_earnings = Number((gross * 0.8).toFixed(2));
      saveState(state);
    }
    return { success: true, data: cons, billing: { total_amount: cons?.total_amount || 25 } };
  }

  if (pathPart.match(/^\/consultations\/[^/]+\/recording$/) && method === 'POST') {
    return { success: true, data: { saved: true } };
  }

  if (pathPart.match(/^\/consultations\/[^/]+$/) && method === 'GET') {
    const id = pathPart.split('/')[2];
    const found = state.consultations.find((c) => c.id === id) || state.consultations[0];
    return { success: true, data: found };
  }

  if (pathPart.startsWith('/chat/messages/') && method === 'GET') {
    const consId = pathPart.replace('/chat/messages/', '');
    return { success: true, data: state.messagesByConsultation[consId] || [] };
  }

  if (pathPart === '/chat/send' && method === 'POST') {
    const consId = body.consultationId;
    const msg: ChatMessage = {
      id: body.id || `msg_${Date.now()}`,
      consultationId: consId,
      senderId: state.user.id,
      senderRole: 'astrologer',
      content: body.content,
      mediaUrl: body.mediaUrl,
      messageType: body.messageType || 'text',
      createdAt: new Date().toISOString(),
    };
    if (!state.messagesByConsultation[consId]) {
      state.messagesByConsultation[consId] = [];
    }
    state.messagesByConsultation[consId].push(msg);
    saveState(state);
    return { success: true, data: msg };
  }

  // ── PAYOUTS ─────────────────────────────────────────────────────────────
  if (pathPart === '/payouts/accounts' && method === 'GET') {
    return { success: true, data: state.payoutAccounts };
  }

  if (pathPart === '/payouts/accounts' && method === 'POST') {
    const acc: PayoutAccount = {
      id: `acc_${Date.now()}`,
      user_id: state.user.id,
      account_type: body.accountType || 'upi',
      account_holder_name: body.accountHolderName || state.user.fullName || 'Astrologer',
      account_number_masked: body.accountNumber ? `****${String(body.accountNumber).slice(-4)}` : undefined,
      ifsc_code: body.ifscCode,
      upi_id: body.upiId,
      is_primary: state.payoutAccounts.length === 0,
      is_verified: true,
      created_at: new Date().toISOString(),
    };
    state.payoutAccounts.push(acc);
    saveState(state);
    return { success: true, data: acc };
  }

  if (pathPart === '/payouts/request' && method === 'POST') {
    const amount = Number(body.amount || 0);
    if (amount > 0 && amount <= state.earnings.earnings.available_balance) {
      state.earnings.earnings.available_balance -= amount;
      state.earnings.earnings.pending_payout_amount += amount;
      state.earnings.payoutRequests.unshift({
        id: `pay_${Date.now()}`,
        amount,
        status: 'pending',
        created_at: new Date().toISOString(),
      });
      saveState(state);
    }
    return { success: true, data: { requested: true, amount } };
  }

  // ── USERS & NOTIFICATIONS ───────────────────────────────────────────────
  if (pathPart === '/users/profile' && method === 'PUT') {
    state.user = {
      ...state.user,
      fullName: body.fullName || state.user.fullName,
      full_name: body.fullName || state.user.full_name,
      avatarUrl: body.avatarUrl ?? state.user.avatarUrl,
    };
    saveState(state);
    return { success: true, data: state.user };
  }

  if (pathPart === '/users/notifications' && method === 'GET') {
    return { success: true, data: state.notifications };
  }

  if (pathPart.match(/^\/users\/notifications\/[^/]+\/read$/) && method === 'PUT') {
    const id = pathPart.split('/')[3];
    state.notifications = state.notifications.map((n) => (n.id === id ? { ...n, is_read: true } : n));
    saveState(state);
    return { success: true, data: null };
  }

  if (pathPart === '/calls/ice-servers' && method === 'GET') {
    return {
      success: true,
      data: {
        iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }],
      },
    };
  }

  return { success: true, data: null };
}
