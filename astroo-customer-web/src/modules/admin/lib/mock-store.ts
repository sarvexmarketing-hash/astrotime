const STORAGE_KEY = 'astrotime_admin_standalone_v1';

interface AdminDemoState {
  users: any[];
  astrologers: any[];
  applications: any[];
  poojaServices: any[];
  consultations: any[];
  notifications: any[];
}

function createInitialState(): AdminDemoState {
  const now = new Date().toISOString();
  return {
    users: [
      {
        id: 'u-1',
        full_name: 'Aarav Sharma',
        email: 'seeker@astrotime.app',
        phone: '+919876543210',
        avatar_url: null,
        role: 'customer',
        status: 'active',
        created_at: new Date(Date.now() - 86400000 * 10).toISOString(),
      },
      {
        id: 'u-2',
        full_name: 'Priya Verma',
        email: 'priya.v@example.com',
        phone: '+919811223344',
        avatar_url: null,
        role: 'customer',
        status: 'active',
        created_at: new Date(Date.now() - 86400000 * 4).toISOString(),
      },
      {
        id: 'u-3',
        full_name: 'Ananya Iyer',
        email: 'ananya.iyer@example.com',
        phone: '+919822334455',
        avatar_url: null,
        role: 'customer',
        status: 'active',
        created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
      },
    ],
    astrologers: [
      {
        id: 'deecc343-302f-41a2-8aa0-d2a5509dc1bd',
        display_name: 'Pt. Javed Sayed',
        full_name: 'Pt. Javed Sayed',
        email: 'astrologer.javed@astrotime.it.com',
        phone: '+919800000001',
        bio: 'Senior Vedic Astrologer, Vastu Expert & Kundli Specialist.',
        experience_years: 12,
        per_minute_rate: 25,
        call_per_minute_rate: 35,
        is_verified: true,
        verification_status: 'approved',
        is_online: true,
        is_chat_enabled: true,
        is_call_enabled: true,
        is_muhurat_eligible: true,
        rating: 5.0,
        total_reviews: 420,
        total_consultations: 1250,
        total_earnings: 48500,
        available_balance: 14200,
        withdrawn_amount: 34300,
        platform_commission: 12125,
        gross_revenue: 60625,
        languages: ['English', 'Hindi', 'Urdu'],
        specializations: ['Vedic', 'Kundli', 'Numerology'],
        created_at: new Date(Date.now() - 86400000 * 30).toISOString(),
      },
      {
        id: 'f7d44301-df84-477f-a4c2-e080768d378c',
        display_name: 'Acharya Aditya Sharma',
        full_name: 'Acharya Aditya Sharma',
        email: 'astrologer.aditya@astrotime.it.com',
        phone: '+919800000002',
        bio: 'Prashna Kundli and Vedic Marriage compatibility counselor.',
        experience_years: 15,
        per_minute_rate: 30,
        call_per_minute_rate: 40,
        is_verified: true,
        verification_status: 'approved',
        is_online: true,
        is_chat_enabled: true,
        is_call_enabled: true,
        is_muhurat_eligible: true,
        rating: 4.9,
        total_reviews: 890,
        total_consultations: 2400,
        total_earnings: 62000,
        available_balance: 18000,
        withdrawn_amount: 44000,
        platform_commission: 15500,
        gross_revenue: 77500,
        languages: ['Hindi', 'Sanskrit', 'English'],
        specializations: ['Vedic', 'Marriage', 'Kundli'],
        created_at: new Date(Date.now() - 86400000 * 45).toISOString(),
      },
    ],
    applications: [
      {
        id: 'app-pending-01',
        application_id: 'APP-2026-109',
        full_name: 'Pandit Suresh Tiwari',
        display_name: 'Acharya Suresh Tiwari',
        email: 'suresh.tiwari@example.com',
        phone: '+919844556677',
        skills: ['Vedic', 'Kundli', 'Muhurtham'],
        languages: ['Hindi', 'Sanskrit'],
        years_of_experience: 11,
        bio: 'Traditional Jyotish Acharya from Varanasi specializing in Horoscope & Muhurat.',
        location: 'Varanasi, UP',
        status: 'SUBMITTED',
        submitted_at: now,
        documents: [],
        document_names: ['Jyotish_Certificate.pdf'],
      },
    ],
    poojaServices: [
      {
        id: '10000000-0000-0000-0000-000000000001',
        name: 'Maha Ganapati Pooja',
        slug: 'maha-ganapati-pooja',
        description: 'Removes all obstacles and brings success, peace, and prosperity.',
        category: 'Pooja',
        duration_minutes: 45,
        price: 1500,
        samagri_included: true,
        is_active: true,
      },
      {
        id: '10000000-0000-0000-0000-000000000002',
        name: 'Navagraha Shanti Havan',
        slug: 'navagraha-shanti-havan',
        description: 'Pacifies all nine planetary doshas and balances planetary energies.',
        category: 'Pooja',
        duration_minutes: 90,
        price: 3100,
        samagri_included: true,
        is_active: true,
      },
      {
        id: '30000000-0000-0000-0000-000000000001',
        name: 'Natural Yellow Sapphire (Pukhraj)',
        slug: 'natural-yellow-sapphire-pukhraj',
        description: 'Vedic Astrologer Recommended for Jupiter (Guru).',
        category: 'Gemstones',
        duration_minutes: 7500,
        price: 4500,
        samagri_included: true,
        is_active: true,
      },
    ],
    consultations: [
      {
        id: 'cons-admin-1',
        user_id: 'u-1',
        customer_name: 'Aarav Sharma',
        astrologer_name: 'Pt. Javed Sayed',
        type: 'chat',
        state: 'ENDED',
        platform_fee: 50,
        total_amount: 250,
        created_at: new Date(Date.now() - 3600000 * 5).toISOString(),
      },
      {
        id: 'cons-admin-2',
        user_id: 'u-2',
        customer_name: 'Priya Verma',
        astrologer_name: 'Acharya Aditya Sharma',
        type: 'call',
        state: 'ENDED',
        platform_fee: 80,
        total_amount: 400,
        created_at: new Date(Date.now() - 86400000).toISOString(),
      },
    ],
    notifications: [
      {
        id: 'adm-notif-1',
        title: 'New Astrologer KYC Application',
        message: 'Acharya Suresh Tiwari submitted a practitioner application for review.',
        type: 'kyc',
        link: '/admin/astrologers/verification',
        isRead: false,
        createdAt: now,
      },
    ],
  };
}

function loadState(): AdminDemoState {
  if (typeof window === 'undefined') return createInitialState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as AdminDemoState;
  } catch {
    // ignore
  }
  const initial = createInitialState();
  saveState(initial);
  return initial;
}

function saveState(state: AdminDemoState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

function normalizeAdminApiUrl(raw?: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : trimmed.startsWith('localhost') || trimmed.startsWith('127.0.0.1')
    ? `http://${trimmed}`
    : `https://${trimmed}`;
  return withProto.replace(/\/+$/, '').replace(/\/api\/v1$/i, '');
}

async function forwardCustomerAdminBridge(cleanUrl: string, options: RequestInit = {}): Promise<any | null> {
  if (typeof window === 'undefined') return null;
  const base =
    normalizeAdminApiUrl(process.env.NEXT_PUBLIC_API_URL) ||
    (['localhost', '127.0.0.1'].includes(window.location.hostname) ? 'http://localhost:5005' : null);
  if (!base) return null;
  let res: Response;
  try {
    res = await fetch(`${base}${cleanUrl}`, {
      method: options.method || 'GET',
      headers: { 'Content-Type': 'application/json', ...((options.headers as Record<string, string>) || {}) },
      body: options.body,
    });
  } catch {
    return null;
  }
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload?.detail || payload?.error?.message || payload?.message || `Request failed (${res.status})`);
  }
  return payload;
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

  // ── ADMIN STATS ─────────────────────────────────────────────────────────
  if (pathPart === '/admin/stats' && method === 'GET') {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const today = new Date().getDay();
    const trend = [];
    const sampleValues = [1800, 2400, 3100, 2750, 4200, 3850, 4900];
    for (let i = 6; i >= 0; i--) {
      const idx = (today - i + 7) % 7;
      trend.push({ name: days[idx], total: sampleValues[6 - i] });
    }
    return {
      success: true,
      data: {
        totalUsers: state.users.length + 1240,
        newUsersThisWeek: 48,
        activeAstrologers: state.astrologers.filter((a) => a.is_verified).length,
        pendingAstrologers: state.applications.filter((a) => a.status === 'SUBMITTED' || a.status === 'UNDER_REVIEW').length,
        activeConsultations: 6,
        totalRevenue: 138125,
        platformEarnings: 27625,
        revenueTrend: trend,
        recentConsultations: state.consultations,
      },
    };
  }

  // ── ADMIN NOTIFICATIONS ─────────────────────────────────────────────────
  if (pathPart === '/admin/notifications' && method === 'GET') {
    return {
      success: true,
      data: state.notifications,
      unreadCount: state.notifications.filter((n) => !n.isRead).length,
    };
  }

  // ── ADMIN USERS ─────────────────────────────────────────────────────────
  if (pathPart === '/admin/users' && method === 'GET') {
    return { success: true, data: state.users };
  }

  if (pathPart.match(/^\/admin\/users\/[^/]+$/) && method === 'PUT') {
    const id = pathPart.split('/')[3];
    state.users = state.users.map((u) => (u.id === id ? { ...u, ...body } : u));
    saveState(state);
    return { success: true, data: state.users.find((u) => u.id === id) };
  }

  // ── ADMIN ASTROLOGERS ───────────────────────────────────────────────────
  if (pathPart === '/admin/astrologers' && method === 'GET') {
    const bridged = await forwardCustomerAdminBridge(cleanUrl, options);
    if (bridged) return bridged;
    return { success: true, data: state.astrologers };
  }

  if (pathPart.match(/^\/admin\/astrologers\/[^/]+\/earnings$/) && method === 'GET') {
    const id = pathPart.split('/')[3];
    const astro = state.astrologers.find((a) => a.id === id);
    return {
      success: true,
      data: {
        total_earnings: astro?.total_earnings ?? 10000,
        available_balance: astro?.available_balance ?? 5000,
        withdrawn_amount: astro?.withdrawn_amount ?? 5000,
        pending_payout_amount: 0,
        platform_commission: astro?.platform_commission ?? 2500,
        gross_revenue: astro?.gross_revenue ?? 12500,
      },
    };
  }

  if (pathPart.match(/^\/admin\/astrologers\/[^/]+\/verify$/) && method === 'PUT') {
    const bridged = await forwardCustomerAdminBridge(cleanUrl, options);
    if (bridged) return bridged;
    const id = pathPart.split('/')[3];
    const rawStatus = String(body.status || '').toLowerCase();
    const isRejected = rawStatus === 'rejected';
    const isSuspended = rawStatus === 'suspended';
    const isApproved = !isRejected && !isSuspended && (rawStatus === 'approved' || rawStatus === 'verified' || body.isVerified !== false);
    const nextAstroStatus = isApproved ? 'approved' : isRejected ? 'rejected' : isSuspended ? 'suspended' : 'pending';
    const nextAppStatus = isApproved ? 'APPROVED' : (isRejected || isSuspended) ? 'REJECTED' : 'UNDER_REVIEW';
    state.astrologers = state.astrologers.map((a) =>
      a.id === id
        ? {
            ...a,
            ...body,
            is_verified: isApproved,
            verification_status: nextAstroStatus,
            is_online: isApproved,
            rejection_reason: body.reason || null,
          }
        : a
    );
    state.applications = state.applications.map((app) =>
      app.astrologer_id === id || app.id === id
        ? { ...app, status: nextAppStatus, rejection_reason: body.reason || null }
        : app
    );
    saveState(state);
    return { success: true, data: state.astrologers.find((a) => a.id === id) };
  }

  if (pathPart.match(/^\/admin\/astrologers\/[^/]+\/payout$/) && method === 'POST') {
    const id = pathPart.split('/')[3];
    const amt = Number(body.amount || 0);
    state.astrologers = state.astrologers.map((a) =>
      a.id === id
        ? {
            ...a,
            available_balance: Math.max(0, Number(a.available_balance || 0) - amt),
            withdrawn_amount: Number(a.withdrawn_amount || 0) + amt,
          }
        : a
    );
    saveState(state);
    return { success: true, data: { paid: amt } };
  }

  if (pathPart.match(/^\/admin\/astrologers\/[^/]+$/) && method === 'PUT') {
    const id = pathPart.split('/')[3];
    state.astrologers = state.astrologers.map((a) => (a.id === id ? { ...a, ...body } : a));
    saveState(state);
    return { success: true, data: state.astrologers.find((a) => a.id === id) };
  }

  if (pathPart.match(/^\/admin\/astrologers\/[^/]+$/) && method === 'DELETE') {
    const id = pathPart.split('/')[3];
    state.astrologers = state.astrologers.filter((a) => a.id !== id);
    saveState(state);
    return { success: true, data: null };
  }

  // ── ASTROLOGER APPLICATIONS ─────────────────────────────────────────────
  if (pathPart === '/astrologer-applications/admin' && method === 'GET') {
    const bridged = await forwardCustomerAdminBridge(cleanUrl, options);
    if (bridged) return bridged;
    const status = (params.get('status') || 'all').toLowerCase();
    const search = (params.get('search') || '').toLowerCase();
    let list = [...state.applications];
    if (status !== 'all') {
      list = list.filter((a) => {
        const s = (a.status || '').toLowerCase();
        if (status === 'pending') return s === 'submitted' || s === 'pending';
        return s === status;
      });
    }
    if (search) {
      list = list.filter(
        (a) =>
          (a.full_name || '').toLowerCase().includes(search) ||
          (a.display_name || '').toLowerCase().includes(search) ||
          (a.email || '').toLowerCase().includes(search)
      );
    }
    return {
      success: true,
      data: list,
      counts: {
        all: state.applications.length,
        pending: state.applications.filter((a) => a.status === 'SUBMITTED').length,
        under_review: state.applications.filter((a) => a.status === 'UNDER_REVIEW').length,
        approved: state.applications.filter((a) => a.status === 'APPROVED').length,
        rejected: state.applications.filter((a) => a.status === 'REJECTED').length,
      },
    };
  }

  if (pathPart.match(/^\/astrologer-applications\/admin\/[^/]+$/) && method === 'GET') {
    const bridged = await forwardCustomerAdminBridge(cleanUrl, options);
    if (bridged) return bridged;
    const id = pathPart.split('/')[3];
    const app = state.applications.find((a) => a.id === id) || state.applications[0];
    return { success: true, data: app };
  }

  if (pathPart.match(/^\/astrologer-applications\/admin\/[^/]+\/(approve|reject|under-review)$/) && method === 'POST') {
    const bridged = await forwardCustomerAdminBridge(cleanUrl, options);
    if (bridged) return bridged;
    const parts = pathPart.split('/');
    const id = parts[3];
    const action = parts[4];
    const nextStatus = action === 'approve' ? 'APPROVED' : action === 'reject' ? 'REJECTED' : 'UNDER_REVIEW';
    const targetApp = state.applications.find((a) => a.id === id || a.application_id === id);
    state.applications = state.applications.map((a) =>
      a.id === id || a.application_id === id
        ? {
            ...a,
            status: nextStatus,
            rejection_reason: action === 'reject' ? (body.rejectionReason || body.reason || 'Rejected by Admin') : null,
          }
        : a
    );
    const astroId = targetApp?.astrologer_id;
    state.astrologers = state.astrologers.map((astro) => {
      if (astro.id === astroId || astro.application_id === id || astro.email === targetApp?.email) {
        return {
          ...astro,
          is_verified: action === 'approve',
          verification_status: action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'under_review',
          is_online: action === 'approve',
          per_minute_rate: body.chatRate ?? astro.per_minute_rate,
          call_per_minute_rate: body.callRate ?? astro.call_per_minute_rate,
          rejection_reason: action === 'reject' ? (body.rejectionReason || body.reason || 'Rejected by Admin') : null,
        };
      }
      return astro;
    });
    saveState(state);
    return { success: true, data: state.applications.find((a) => a.id === id || a.application_id === id) };
  }

  if (pathPart.match(/^\/astrologer-applications\/admin\/[^/]+$/) && method === 'PUT') {
    const bridged = await forwardCustomerAdminBridge(cleanUrl, options);
    if (bridged) return bridged;
    const id = pathPart.split('/')[3];
    state.applications = state.applications.map((a) => (a.id === id ? { ...a, ...body } : a));
    saveState(state);
    return { success: true, data: state.applications.find((a) => a.id === id) };
  }

  // ── POOJA & SHOP SERVICES ───────────────────────────────────────────────
  if (pathPart === '/pooja/services' && method === 'GET') {
    return { success: true, data: state.poojaServices };
  }

  return { success: true, data: null };
}
