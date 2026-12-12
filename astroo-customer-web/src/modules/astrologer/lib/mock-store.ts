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

  // ── SHARED BRIDGE OR SAME-ORIGIN ADMIN STORE HELPERS ────────────────────
  const ADMIN_STORAGE_KEY = 'astrotime_admin_standalone_v1';
  const SESSIONS_KEY = 'astrotime_astrologer_sessions_v1';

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

  const getApiBase = (): string | null => {
    const envApi = normalizeApiUrl(process.env.NEXT_PUBLIC_API_URL);
    if (envApi) return envApi;
    if (typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname)) {
      return normalizeApiUrl(process.env.NEXT_PUBLIC_CHAT_API_URL) || 'http://localhost:5005';
    }
    return null;
  };

  const callBridgeIfAvailable = async (path: string, init: RequestInit): Promise<{ handled: boolean; data?: any }> => {
    const base = getApiBase();
    if (!base) return { handled: false };
    let res: Response;
    try {
      res = await fetch(`${base}${path}`, init);
    } catch {
      return { handled: false };
    }
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(payload?.detail || payload?.error?.message || payload?.message || `Request failed (${res.status})`);
    }
    return { handled: true, data: payload };
  };

  const loadSharedAdminStore = (): { astrologers: any[]; applications: any[]; [k: string]: any } => {
    if (typeof window === 'undefined') return { astrologers: [], applications: [] };
    try {
      const raw = localStorage.getItem(ADMIN_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        parsed.astrologers = Array.isArray(parsed.astrologers) ? parsed.astrologers : [];
        parsed.applications = Array.isArray(parsed.applications) ? parsed.applications : [];
        return parsed;
      }
    } catch {
      // ignore
    }
    const seeded = {
      users: [],
      astrologers: [
        {
          id: state.profile.id,
          display_name: state.profile.display_name,
          full_name: state.user.fullName,
          email: state.user.email,
          phone: state.user.phone,
          bio: state.profile.bio,
          experience_years: state.profile.experience_years,
          per_minute_rate: state.profile.per_minute_rate,
          call_per_minute_rate: state.profile.call_per_minute_rate,
          is_verified: true,
          verification_status: 'approved',
          is_online: true,
          is_chat_enabled: true,
          is_call_enabled: true,
          is_muhurat_eligible: true,
          languages: state.profile.languages,
          specializations: state.profile.specializations,
          password: state.user.email === 'astrologer.javed@astrotime.it.com' ? 'Astro@123' : 'Astro@123',
          created_at: new Date().toISOString(),
        },
      ],
      applications: [],
      poojaServices: [],
      consultations: [],
      notifications: [],
    };
    localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(seeded));
    return seeded;
  };

  const saveSharedAdminStore = (adminState: any) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(adminState));
    }
  };

  // ── AUTH ────────────────────────────────────────────────────────────────
  if (pathPart === '/auth/login' && method === 'POST') {
    const bridged = await callBridgeIfAvailable('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (bridged.handled) {
      if (bridged.data?.data?.user) {
        state.user = bridged.data.data.user;
        if (bridged.data.data.user.astrologerProfile) {
          state.profile = { ...state.profile, ...bridged.data.data.user.astrologerProfile };
        }
        saveState(state);
      }
      return bridged.data;
    }

    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!email || !password) {
      throw new Error('Please enter your registered email address and password.');
    }
    const shared = loadSharedAdminStore();
    const matched = shared.astrologers.find(
      (a) => String(a.email || '').trim().toLowerCase() === email
    );
    if (!matched) {
      throw new Error('No astrologer account found with this email. Please apply for verification first.');
    }
    const expectedPass = matched.password || 'Astro@123';
    if (password !== expectedPass) {
      throw new Error('Invalid email or password.');
    }
    const verStatus = String(matched.verification_status || 'pending').toLowerCase();
    if (verStatus === 'rejected') {
      throw new Error(`Your verification application was rejected by Admin${matched.rejection_reason ? ': ' + matched.rejection_reason : '.'}`);
    }
    if (verStatus === 'suspended') {
      throw new Error('Your astrologer account has been suspended by Admin.');
    }
    if (!matched.is_verified || (verStatus !== 'approved' && verStatus !== 'verified')) {
      throw new Error('Your verification application is pending Admin approval. Please wait until Admin accepts your application in the Admin Portal.');
    }

    const token = `astro_local_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const sessions = JSON.parse(localStorage.getItem(SESSIONS_KEY) || '{}');
    sessions[token] = matched.id;
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));

    const loggedUser: User = {
      ...state.user,
      id: matched.id,
      email: matched.email,
      phone: matched.phone || '',
      fullName: matched.full_name || matched.display_name,
      full_name: matched.full_name || matched.display_name,
      avatarUrl: matched.avatar_url || '',
      isVerified: true,
      is_verified: true,
      verification_status: 'approved',
      astrologerProfile: {
        ...state.profile,
        id: matched.id,
        display_name: matched.display_name || matched.full_name,
        bio: matched.bio || '',
        experience_years: matched.experience_years || 0,
        per_minute_rate: matched.per_minute_rate || 20,
        call_per_minute_rate: matched.call_per_minute_rate || 25,
        is_verified: true,
        verification_status: 'approved',
        languages: matched.languages || [],
        specializations: matched.specializations || [],
      },
      astrologerApplication: {
        id: matched.application_id || matched.id,
        application_id: matched.application_id || matched.id,
        status: 'APPROVED',
        submitted_at: matched.created_at || new Date().toISOString(),
      },
    };
    state.user = loggedUser;
    state.profile = loggedUser.astrologerProfile!;
    saveState(state);
    return { success: true, data: { user: loggedUser, accessToken: token } };
  }

  if (pathPart === '/auth/register' && method === 'POST') {
    throw new Error('Astrologers must submit a verification application first and wait for Admin approval before signing in.');
  }

  if (pathPart === '/auth/me' && method === 'GET') {
    const headersObj = (options.headers as Record<string, string>) || {};
    const authHeader = headersObj.Authorization || headersObj.authorization || '';
    const bridged = await callBridgeIfAvailable('/auth/me', {
      method: 'GET',
      headers: authHeader ? { Authorization: authHeader } : {},
    });
    if (bridged.handled) {
      if (bridged.data?.data) {
        state.user = bridged.data.data;
        if (bridged.data.data.astrologerProfile) {
          state.profile = { ...state.profile, ...bridged.data.data.astrologerProfile };
        }
        saveState(state);
      }
      return bridged.data;
    }

    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) throw new Error('Not authenticated');
    const sessions = JSON.parse(localStorage.getItem(SESSIONS_KEY) || '{}');
    const astroId = sessions[token];
    const shared = loadSharedAdminStore();
    const matched = shared.astrologers.find((a) => a.id === astroId);
    if (!matched || !matched.is_verified) {
      throw new Error('Session expired or astrologer not approved');
    }
    return { success: true, data: { ...state.user, astrologerProfile: state.profile } };
  }

  if (pathPart === '/auth/logout' && method === 'POST') {
    const headersObj = (options.headers as Record<string, string>) || {};
    const authHeader = headersObj.Authorization || headersObj.authorization || '';
    await callBridgeIfAvailable('/auth/logout', {
      method: 'POST',
      headers: authHeader ? { Authorization: authHeader } : {},
    }).catch(() => null);
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (token && typeof window !== 'undefined') {
      const sessions = JSON.parse(localStorage.getItem(SESSIONS_KEY) || '{}');
      delete sessions[token];
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
    }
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

  // ── APPLICATIONS (Submitted to Admin Portal as SUBMITTED) ───────────────
  if (pathPart === '/astrologer-applications' && method === 'POST') {
    const bridged = await callBridgeIfAvailable('/astrologer-applications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (bridged.handled) {
      if (bridged.data?.data?.applicationId) {
        state.applications[bridged.data.data.applicationId] = bridged.data.data;
        saveState(state);
      }
      return bridged.data;
    }

    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!email || !email.includes('@')) throw new Error('A valid email address is required.');
    if (password.length < 6) throw new Error('Password must be at least 6 characters long.');

    const shared = loadSharedAdminStore();
    const existing = shared.astrologers.find((a) => String(a.email || '').trim().toLowerCase() === email);
    if (existing) {
      const st = String(existing.verification_status || '').toLowerCase();
      if (st === 'approved' || st === 'verified' || existing.is_verified) {
        throw new Error('An approved astrologer account with this email already exists. Please log in.');
      }
      if (st === 'pending' || st === 'submitted' || st === 'under_review') {
        throw new Error('An application with this email is already pending Admin verification.');
      }
    }

    const appId = `APP-${Date.now()}`;
    const astroId = existing?.id || `astro-${Date.now()}`;
    const now = new Date().toISOString();
    const fullName = String(body.fullName || 'Astrologer Partner').trim();
    const displayName = String(body.displayName || fullName).trim();

    const newAstro = {
      id: astroId,
      user_id: astroId,
      application_id: appId,
      display_name: displayName,
      full_name: fullName,
      email,
      phone: String(body.phone || ''),
      bio: String(body.bio || ''),
      experience_years: Number(body.yearsOfExperience) || 0,
      per_minute_rate: 20,
      call_per_minute_rate: 25,
      is_verified: false,
      verification_status: 'pending',
      is_online: false,
      is_chat_enabled: true,
      is_call_enabled: true,
      is_muhurat_eligible: Array.isArray(body.skills) && body.skills.includes('Muhurtham'),
      rating: 5.0,
      total_reviews: 0,
      total_consultations: 0,
      languages: body.languages || [],
      specializations: body.skills || [],
      avatar_url: body.profilePhoto || '',
      aadhaar_number: body.aadhaarNumber || '',
      pan_number: body.panNumber || '',
      bank_name: body.bankName || '',
      account_holder_name: body.accountHolderName || '',
      account_number: body.accountNumber || '',
      ifsc_code: body.ifscCode || '',
      upi_id: body.upiId || '',
      application_documents: body.documents || [],
      application_document_names: body.documentNames || [],
      application_certificates: body.certificates || [],
      application_certificate_names: body.certificateNames || [],
      password,
      created_at: now,
    };

    const newApp = {
      id: appId,
      application_id: appId,
      astrologer_id: astroId,
      full_name: fullName,
      display_name: displayName,
      email,
      phone: String(body.phone || ''),
      skills: body.skills || [],
      languages: body.languages || [],
      years_of_experience: Number(body.yearsOfExperience) || 0,
      bio: String(body.bio || ''),
      location: String(body.location || ''),
      status: 'SUBMITTED',
      submitted_at: now,
      documents: body.documents || [],
      document_names: body.documentNames || [],
      certificates: body.certificates || [],
      certificate_names: body.certificateNames || [],
      aadhaar_number: body.aadhaarNumber || '',
      pan_number: body.panNumber || '',
      bank_name: body.bankName || '',
      account_holder_name: body.accountHolderName || '',
      account_number: body.accountNumber || '',
      ifsc_code: body.ifscCode || '',
      upi_id: body.upiId || '',
      avatar_url: body.profilePhoto || '',
    };

    shared.astrologers = [newAstro, ...shared.astrologers.filter((a) => a.id !== astroId)];
    shared.applications = [newApp, ...shared.applications.filter((a) => a.id !== appId)];
    saveSharedAdminStore(shared);

    const appRes = {
      id: appId,
      applicationId: appId,
      status: 'SUBMITTED' as const,
      submittedAt: now,
      astrologerId: astroId,
    };
    state.applications[appId] = appRes;
    saveState(state);
    return { success: true, data: appRes };
  }

  if (pathPart.startsWith('/astrologer-applications/status/') && method === 'GET') {
    const appId = pathPart.replace('/astrologer-applications/status/', '');
    const bridged = await callBridgeIfAvailable(`/astrologer-applications/status/${encodeURIComponent(appId)}`, {
      method: 'GET',
    });
    if (bridged.handled) return bridged.data;
    const shared = loadSharedAdminStore();
    const found = shared.applications.find((a) => a.id === appId || a.application_id === appId);
    return {
      success: true,
      data: found ? { applicationId: appId, status: found.status, rejectionReason: found.rejection_reason } : (state.applications[appId] || { applicationId: appId, status: 'SUBMITTED' }),
    };
  }

  // ── CONSULTATIONS & CHAT (Shared Real-Time Bridge) ─────────────────────
  if (
    typeof window !== 'undefined' &&
    (pathPart.startsWith('/consultations') || pathPart.startsWith('/chat/'))
  ) {
    const bridgeBase =
      normalizeApiUrl(process.env.NEXT_PUBLIC_CHAT_API_URL) ||
      getApiBase();
    if (bridgeBase) {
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
