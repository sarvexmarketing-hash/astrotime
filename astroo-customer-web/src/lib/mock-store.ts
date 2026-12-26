import {
  Astrologer,
  ChatMessage,
  Consultation,
  PoojaBooking,
  PoojaService,
  Transaction,
  User,
  Wallet,
  AppNotification,
} from './types';

export interface ShopAndPoojaItem extends PoojaService {
  category?: string;
  samagri_included?: boolean;
}

const STORAGE_KEY = 'astrotime_customer_standalone_v1';

export const SEED_ASTROLOGERS: Astrologer[] = [
  {
    id: 'deecc343-302f-41a2-8aa0-d2a5509dc1bd',
    display_name: 'Pt. Javed Sayed',
    bio: 'Senior Vedic Astrologer, Vastu Expert & Kundli Specialist with deep planetary analysis expertise.',
    avatar_url: '/images/pandit_astrotime_1.jpg',
    experience_years: 12,
    hourly_rate: 1500,
    per_minute_rate: 25,
    call_per_minute_rate: 35,
    is_muhurat_eligible: true,
    is_chat_enabled: true,
    is_call_enabled: true,
    is_verified: true,
    is_online: true,
    is_busy: false,
    rating: 5.0,
    total_reviews: 420,
    total_consultations: 1250,
    languages: ['English', 'Hindi', 'Urdu'],
    specializations: ['Vedic', 'Kundli', 'Numerology', 'Career & Wealth'],
    reviews: [
      {
        id: 'rev-1',
        rating: 5,
        comment: 'Remarkably accurate career predictions and calm, practical remedies.',
        created_at: '2026-11-18T10:00:00.000Z',
        user_name: 'Priya Sharma',
      },
      {
        id: 'rev-2',
        rating: 5,
        comment: 'Explained my dasha transition clearly in minutes.',
        created_at: '2026-11-10T14:30:00.000Z',
        user_name: 'Rahul Verma',
      },
    ],
  },
  {
    id: 'f7d44301-df84-477f-a4c2-e080768d378c',
    display_name: 'Acharya Aditya Sharma',
    bio: 'Renowned Prashna Kundli, Vedic Marriage compatibility & Love Relationship counselor.',
    avatar_url: '/images/pandit_astrotime_2.jpg',
    experience_years: 15,
    hourly_rate: 1800,
    per_minute_rate: 30,
    call_per_minute_rate: 40,
    is_muhurat_eligible: true,
    is_chat_enabled: true,
    is_call_enabled: true,
    is_verified: true,
    is_online: true,
    is_busy: false,
    rating: 4.9,
    total_reviews: 890,
    total_consultations: 2400,
    languages: ['Hindi', 'Sanskrit', 'English'],
    specializations: ['Vedic', 'Marriage', 'Love & Relationship', 'Kundli'],
    reviews: [
      {
        id: 'rev-3',
        rating: 5,
        comment: 'Very insightful Gun Milan and Manglik analysis for our wedding.',
        created_at: '2026-11-20T09:15:00.000Z',
        user_name: 'Ananya Iyer',
      },
    ],
  },
  {
    id: '903ddb5f-cf6c-492a-90f0-e3cd330d9b17',
    display_name: 'Tarot Reader Meera',
    bio: 'Intuitive Tarot Master, Angel Card Healer and Crystal Energy Consultant.',
    avatar_url: '/images/pandit_astrotime_3.jpg',
    experience_years: 8,
    hourly_rate: 1200,
    per_minute_rate: 20,
    call_per_minute_rate: 30,
    is_muhurat_eligible: false,
    is_chat_enabled: true,
    is_call_enabled: true,
    is_verified: true,
    is_online: true,
    is_busy: false,
    rating: 4.8,
    total_reviews: 310,
    total_consultations: 950,
    languages: ['English', 'Hindi'],
    specializations: ['Tarot', 'Love & Relationship', 'Career & Wealth'],
  },
  {
    id: '5dadadc0-f71a-4d44-adfd-5587612bdfcb',
    display_name: 'Dr. Raman Shastri',
    bio: 'PhD in Jyotish Vidya, specialist in Kaal Sarp & Manglik Dosha remedies.',
    avatar_url: '/images/pandit_astrotime_1.jpg',
    experience_years: 20,
    hourly_rate: 2400,
    per_minute_rate: 40,
    call_per_minute_rate: 50,
    is_muhurat_eligible: true,
    is_chat_enabled: true,
    is_call_enabled: true,
    is_verified: true,
    is_online: true,
    is_busy: false,
    rating: 5.0,
    total_reviews: 1450,
    total_consultations: 4100,
    languages: ['Hindi', 'English', 'Gujarati'],
    specializations: ['Vedic', 'Kundli', 'Vastu', 'Marriage'],
  },
  {
    id: 'b1c2dc67-988a-4b84-bb5e-5cf62b5aa523',
    display_name: 'Numerologist Priya Kapoor',
    bio: 'Name correction, Business numerology, Palmistry, and destiny matrix specialist.',
    avatar_url: '/images/pandit_astrotime_3.jpg',
    experience_years: 9,
    hourly_rate: 1500,
    per_minute_rate: 25,
    call_per_minute_rate: 35,
    is_muhurat_eligible: false,
    is_chat_enabled: true,
    is_call_enabled: true,
    is_verified: true,
    is_online: false,
    is_busy: false,
    rating: 4.9,
    total_reviews: 520,
    total_consultations: 1600,
    languages: ['English', 'Hindi', 'Punjabi'],
    specializations: ['Numerology', 'Palmistry', 'Career & Wealth', 'Tarot'],
  },
  {
    id: '9a68ac9f-fd01-4f29-be64-fa10f87cc7ec',
    display_name: 'Pandit Radhe Mohan',
    bio: 'Specialist in Muhurat, Griha Pravesh, Palmistry, and Vedic Pooja ritual counseling.',
    avatar_url: '/images/pandit_astrotime_2.jpg',
    experience_years: 14,
    hourly_rate: 1500,
    per_minute_rate: 25,
    call_per_minute_rate: 35,
    is_muhurat_eligible: true,
    is_chat_enabled: true,
    is_call_enabled: true,
    is_verified: true,
    is_online: true,
    is_busy: false,
    rating: 4.7,
    total_reviews: 260,
    total_consultations: 780,
    languages: ['Hindi', 'Sanskrit'],
    specializations: ['Vedic', 'Vastu', 'Marriage', 'Palmistry'],
  },
];

export const SEED_POOJA_AND_SHOP: ShopAndPoojaItem[] = [
  {
    id: '10000000-0000-0000-0000-000000000001',
    name: 'Maha Ganapati Pooja',
    slug: 'maha-ganapati-pooja',
    description: 'Removes all obstacles and brings success, peace, and prosperity to new beginnings.',
    category: 'Pooja',
    duration_minutes: 45,
    price: 1500,
    image_url: 'https://images.unsplash.com/photo-1583089892943-e02e5b017b6a?w=600',
    benefits: ['Obstacle Removal', 'Prosperity in Business', 'Wisdom and Intellect'],
    samagri_included: true,
    is_active: true,
  },
  {
    id: '10000000-0000-0000-0000-000000000002',
    name: 'Navagraha Shanti Havan',
    slug: 'navagraha-shanti-havan',
    description: 'Pacifies all nine planetary doshas and balances planetary energies for harmony.',
    category: 'Pooja',
    duration_minutes: 90,
    price: 3100,
    image_url: '/images/pooja_remedy_card.jpg',
    benefits: ['Dosha Removal', 'Health and Longevity', 'Family Harmony'],
    samagri_included: true,
    is_active: true,
  },
  {
    id: '10000000-0000-0000-0000-000000000003',
    name: 'Rudrabhishek Pooja',
    slug: 'rudrabhishek-pooja',
    description: 'Lord Shiva sacred abhishek for overcoming health issues and negative energies.',
    category: 'Pooja',
    duration_minutes: 60,
    price: 2500,
    image_url: '/images/pooja_remedy_card.jpg',
    benefits: ['Health and Healing', 'Mental Peace', 'Negative Energy Protection'],
    samagri_included: true,
    is_active: true,
  },
  {
    id: '10000000-0000-0000-0000-000000000004',
    name: 'Lakshmi Kuber Wealth Pooja',
    slug: 'lakshmi-kuber-wealth-pooja',
    description: 'Sacred Vedic ritual invoking Goddess Lakshmi & Lord Kuber for abundance and business growth.',
    category: 'Pooja',
    duration_minutes: 75,
    price: 2100,
    image_url: 'https://images.unsplash.com/photo-1583089892943-e02e5b017b6a?w=600',
    benefits: ['Wealth & Prosperity', 'Griha Harmony', 'Business Expansion'],
    samagri_included: true,
    is_active: true,
  },
  {
    id: '30000000-0000-0000-0000-000000000001',
    name: 'Natural Yellow Sapphire (Pukhraj) - Lab Certified',
    slug: 'natural-yellow-sapphire-pukhraj',
    description: 'Vedic Astrologer Recommended for Jupiter (Guru). Enhances financial abundance, marriage harmony, and wisdom.',
    category: 'Gemstones',
    duration_minutes: 7500,
    price: 4500,
    image_url: '/images/shop/yellow-sapphire-pukhraj.jpg',
    benefits: ['Ruled by Jupiter (Brihaspati)', 'Recommended for Sagittarius & Pisces', '100% Lab Certified with Energisation'],
    samagri_included: true,
    is_active: true,
  },
  {
    id: '30000000-0000-0000-0000-000000000002',
    name: 'Royal Blue Sapphire (Neelam) - Certified Natural',
    slug: 'royal-blue-sapphire-neelam',
    description: 'Vedic Astrologer Recommended for Saturn (Shani Dev). Bestows rapid career breakthroughs and karmic protection.',
    category: 'Gemstones',
    duration_minutes: 9999,
    price: 5999,
    image_url: '/images/shop/blue-sapphire-neelam.jpg',
    benefits: ['Ruled by Saturn (Shani)', 'Recommended for Capricorn & Aquarius', 'Shields against Sade Sati'],
    samagri_included: true,
    is_active: true,
  },
  {
    id: '30000000-0000-0000-0000-000000000003',
    name: 'Natural Burmese Ruby (Manikya) - Astrologer Certified',
    slug: 'natural-burmese-ruby-manikya',
    description: 'Vedic Astrologer Recommended for Sun (Surya Dev). Enhances leadership charisma and vitality.',
    category: 'Gemstones',
    duration_minutes: 6500,
    price: 3999,
    image_url: '/images/shop/burmese-ruby-manikya.jpg',
    benefits: ['Ruled by Sun (Surya)', 'Recommended for Leo (Simha)', 'Leadership & Vitality'],
    samagri_included: true,
    is_active: true,
  },
  {
    id: '30000000-0000-0000-0000-000000000004',
    name: 'Natural Zambian Emerald (Panna) - Certified Grade',
    slug: 'natural-zambian-emerald-panna',
    description: 'Vedic Astrologer Recommended for Mercury (Budh). Expands mental agility, intellect, and speech eloquence.',
    category: 'Gemstones',
    duration_minutes: 5800,
    price: 3499,
    image_url: '/images/shop/zambian-emerald-panna.jpg',
    benefits: ['Ruled by Mercury (Budh)', 'Recommended for Gemini & Virgo', 'Business Acumen & Speech'],
    samagri_included: true,
    is_active: true,
  },
  {
    id: '30000000-0000-0000-0000-000000000010',
    name: 'Raw Pyrite Golden Wealth Cluster - Money Magnet',
    slug: 'raw-pyrite-golden-wealth-cluster',
    description: 'Astrologer Recommended Stone for Office & Cash Box. Radiates solar abundance and attracts prosperity.',
    category: 'Crystals',
    duration_minutes: 1800,
    price: 999,
    image_url: '/images/shop/raw-pyrite-crystal.jpg',
    benefits: ['Solar Chakra & Wealth Attraction', 'Natural Mineral Cluster', 'Laxmi Puja Energised'],
    samagri_included: true,
    is_active: true,
  },
  {
    id: '30000000-0000-0000-0000-000000000013',
    name: '5-Mukhi Authentic Rudraksha Japa Mala (108+1 Beads)',
    slug: '5-mukhi-authentic-rudraksha-japa-mala',
    description: 'Vedic Astrologer Recommended Sacred Seed Mala ruled by Lord Shiva for peace and spiritual focus.',
    category: 'Rudraksha',
    duration_minutes: 1200,
    price: 599,
    image_url: '/images/shop/rudraksha-mala.jpg',
    benefits: ['Ruled by Lord Shiva', '108+1 Certified Beads', 'Daily Japa & Wearing'],
    samagri_included: true,
    is_active: true,
  },
  {
    id: '30000000-0000-0000-0000-000000000015',
    name: 'Shree Sampoorna Maha Laxmi Yantra - Gold Plated',
    slug: 'shree-sampoorna-maha-laxmi-yantra',
    description: 'Sacred Geometric Cosmic Energy Plate uniting 13 powerful prosperity yantras in one.',
    category: 'Yantras',
    duration_minutes: 2400,
    price: 1199,
    image_url: '/images/shop/maha-laxmi-yantra.jpg',
    benefits: ['13 Divine Prosperity Yantras', '24K Gold Polish Copper', 'For Home Altar & Office'],
    samagri_included: true,
    is_active: true,
  },
];

interface DemoState {
  user: User;
  wallet: Wallet;
  transactions: Transaction[];
  consultations: Consultation[];
  messagesByConsultation: Record<string, ChatMessage[]>;
  poojaBookings: PoojaBooking[];
  savedKundlis: any[];
  notifications: AppNotification[];
}

const DEFAULT_USER: User = {
  id: 'demo-seeker-001',
  email: 'seeker@astrotime.app',
  phone: '+919876543210',
  role: 'customer',
  fullName: 'Aarav Sharma',
  full_name: 'Aarav Sharma',
  avatarUrl: '',
  isVerified: true,
};

function createInitialState(): DemoState {
  const now = new Date().toISOString();
  return {
    user: { ...DEFAULT_USER },
    wallet: {
      id: 'wallet-demo-001',
      user_id: DEFAULT_USER.id,
      balance: 500,
      currency: 'INR',
      updated_at: now,
    },
    transactions: [
      {
        id: 'tx-welcome-001',
        wallet_id: 'wallet-demo-001',
        amount: 500,
        type: 'credit',
        purpose: 'Welcome Bonus Credit',
        balance_after: 500,
        created_at: now,
      },
    ],
    consultations: [
      {
        id: 'cons-sample-001',
        user_id: DEFAULT_USER.id,
        astrologer_id: SEED_ASTROLOGERS[0].id,
        astrologer_name: SEED_ASTROLOGERS[0].display_name,
        astrologer_avatar: SEED_ASTROLOGERS[0].avatar_url,
        type: 'chat',
        state: 'ENDED',
        rate_per_minute: 25,
        total_amount: 125,
        created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
      },
    ],
    messagesByConsultation: {},
    poojaBookings: [
      {
        id: 'pooja-book-001',
        user_id: DEFAULT_USER.id,
        pooja_service_id: SEED_POOJA_AND_SHOP[0].id,
        service_name: SEED_POOJA_AND_SHOP[0].name,
        service_image: SEED_POOJA_AND_SHOP[0].image_url,
        pandit_name: 'Pandit Radhe Mohan',
        booking_date: new Date(Date.now() + 86400000 * 3).toISOString().split('T')[0],
        booking_time: '09:00',
        gotra: 'Kashyapa',
        total_amount: 1500,
        status: 'confirmed',
        created_at: now,
      },
    ],
    savedKundlis: [],
    notifications: [
      {
        id: 'notif-001',
        user_id: DEFAULT_USER.id,
        title: 'Welcome to AstroTime',
        body: 'Your standalone Vedic Astrology portal is ready with ₹500 demo wallet credits.',
        type: 'system',
        is_read: false,
        created_at: now,
      },
      {
        id: 'notif-002',
        user_id: DEFAULT_USER.id,
        title: 'Daily Rashifal Updated',
        body: 'Check today’s auspicious Muhurat and planetary transits for your Rashi.',
        type: 'horoscope',
        is_read: false,
        created_at: now,
      },
    ],
  };
}

function loadState(): DemoState {
  if (typeof window === 'undefined') {
    return createInitialState();
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as DemoState;
    }
  } catch {
    // ignore corrupted storage
  }
  const initial = createInitialState();
  saveState(initial);
  return initial;
}

function saveState(state: DemoState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

const ASTROLOGER_REPLIES = [
  'Namaste! Looking at your planetary dasha, Jupiter aspects your 10th house positively—expect clarity in career decisions within the coming weeks.',
  'Chandra (Moon) placement suggests emotional harmony is improving. Chanting Om Namah Shivaya on Mondays will bring extra peace.',
  'Your Nakshatra aligns well with creative and analytical pursuits. Focus on steady effort during the morning Abhijit Muhurat window.',
  'Saturn’s transit rewards patience right now. Avoid hasty financial commitments on Tuesdays and keep a calm routine.',
];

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

  // ── SHARED BRIDGE OR SAME-ORIGIN CUSTOMER AUTH HELPERS ──────────────────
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

  const getCustomerApiBase = (): string | null => {
    const envApi = normalizeApiUrl(process.env.NEXT_PUBLIC_API_URL);
    if (envApi) return envApi;
    if (typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname)) {
      return normalizeApiUrl(process.env.NEXT_PUBLIC_CHAT_API_URL) || 'http://localhost:5005';
    }
    return null;
  };

  const callCustomerBridge = async (path: string, init: RequestInit): Promise<{ handled: boolean; data?: any }> => {
    const base = getCustomerApiBase();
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

  const CUSTOMER_ACCOUNTS_KEY = 'astrotime_customer_accounts_v1';
  const CUSTOMER_SESSIONS_KEY = 'astrotime_customer_sessions_v1';
  const loadCustomerAccounts = (): any[] => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(CUSTOMER_ACCOUNTS_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    const seeded = [{ ...DEFAULT_USER, password: 'Astro@123' }];
    localStorage.setItem(CUSTOMER_ACCOUNTS_KEY, JSON.stringify(seeded));
    return seeded;
  };

  // ── AUTH (Backed by Shared Local Bridge & Firebase Sessions) ────────────
  if (pathPart === '/auth/login' && method === 'POST') {
    const bridged = await callCustomerBridge('/customer/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (bridged.handled) {
      if (bridged.data?.data?.user) {
        state.user = bridged.data.data.user;
        saveState(state);
      }
      return bridged.data;
    }

    const email = String(body.email || '').trim().toLowerCase();
    const phone = String(body.phone || '').trim();
    const password = String(body.password || '');
    const accounts = loadCustomerAccounts();
    const acc = accounts.find((u) => (email && String(u.email || '').toLowerCase() === email) || (phone && u.phone === phone));
    if (!acc) throw new Error('No account found. Please sign up first.');
    if (acc.password && acc.password !== password) throw new Error('Invalid email or password.');

    const tok = `cust_local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const sessions = JSON.parse(localStorage.getItem(CUSTOMER_SESSIONS_KEY) || '{}');
    sessions[tok] = acc.id;
    localStorage.setItem(CUSTOMER_SESSIONS_KEY, JSON.stringify(sessions));
    const { password: _pw, ...pubUser } = acc;
    state.user = pubUser as User;
    saveState(state);
    return { success: true, data: { user: state.user, accessToken: tok } };
  }

  if (pathPart === '/auth/register' && method === 'POST') {
    const bridged = await callCustomerBridge('/customer/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (bridged.handled) {
      if (bridged.data?.data?.user) {
        state.user = bridged.data.data.user;
        saveState(state);
      }
      return bridged.data;
    }

    const email = body.email ? String(body.email).trim().toLowerCase() : null;
    const phone = body.phone ? String(body.phone).trim() : null;
    const fullName = String(body.fullName || 'Seeker').trim();
    const password = String(body.password || '');
    if (password.length < 6) throw new Error('Password must be at least 6 characters long.');
    const accounts = loadCustomerAccounts();
    if (email && accounts.some((u) => String(u.email || '').toLowerCase() === email)) {
      throw new Error('An account with this email already exists. Please log in.');
    }
    const newUser: any = {
      id: `seeker-${Date.now()}`,
      email,
      phone,
      role: body.role || 'customer',
      fullName,
      full_name: fullName,
      avatarUrl: '',
      isVerified: true,
      password,
    };
    accounts.push(newUser);
    localStorage.setItem(CUSTOMER_ACCOUNTS_KEY, JSON.stringify(accounts));
    const tok = `cust_local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const sessions = JSON.parse(localStorage.getItem(CUSTOMER_SESSIONS_KEY) || '{}');
    sessions[tok] = newUser.id;
    localStorage.setItem(CUSTOMER_SESSIONS_KEY, JSON.stringify(sessions));
    const { password: _pw, ...pubUser } = newUser;
    state.user = pubUser as User;
    saveState(state);
    return { success: true, data: { user: state.user, accessToken: tok } };
  }

  if ((pathPart === '/auth/google' || pathPart === '/auth/firebase') && method === 'POST') {
    const bridged = await callCustomerBridge('/customer/auth/firebase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idToken: body.idToken,
        email: body.email,
        fullName: body.fullName,
        phone: body.phone,
        avatarUrl: body.avatarUrl,
      }),
    });
    if (bridged.handled) {
      if (bridged.data?.data?.user) {
        state.user = bridged.data.data.user;
        saveState(state);
      }
      return bridged.data;
    }

    const email = body.email ? String(body.email).trim().toLowerCase() : state.user?.email || null;
    const fullName = String(body.fullName || (email ? email.split('@')[0] : 'AstroTime Seeker')).trim();
    const accounts = loadCustomerAccounts();
    let acc = email ? accounts.find((u) => String(u.email || '').toLowerCase() === email) : null;
    if (!acc) {
      acc = {
        id: `seeker-${Date.now()}`,
        email,
        phone: body.phone || null,
        role: 'customer',
        fullName,
        full_name: fullName,
        avatarUrl: body.avatarUrl || '',
        isVerified: true,
      };
      accounts.push(acc);
      localStorage.setItem(CUSTOMER_ACCOUNTS_KEY, JSON.stringify(accounts));
    }
    const tok = `cust_local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const sessions = JSON.parse(localStorage.getItem(CUSTOMER_SESSIONS_KEY) || '{}');
    sessions[tok] = acc.id;
    localStorage.setItem(CUSTOMER_SESSIONS_KEY, JSON.stringify(sessions));
    const { password: _pw, ...pubUser } = acc;
    state.user = pubUser as User;
    saveState(state);
    return { success: true, data: { user: state.user, accessToken: tok } };
  }

  if (pathPart === '/auth/me' && method === 'GET') {
    const headersObj = (options.headers as Record<string, string>) || {};
    const authHeader = headersObj.Authorization || headersObj.authorization || '';
    const bridged = await callCustomerBridge('/customer/auth/me', {
      method: 'GET',
      headers: authHeader ? { Authorization: authHeader } : {},
    });
    if (bridged.handled) {
      if (bridged.data?.data) {
        state.user = bridged.data.data;
        saveState(state);
      }
      return bridged.data;
    }

    const tok = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!tok) throw new Error('Not authenticated');
    const sessions = JSON.parse(localStorage.getItem(CUSTOMER_SESSIONS_KEY) || '{}');
    const uid = sessions[tok];
    const acc = loadCustomerAccounts().find((u) => u.id === uid);
    if (!acc) throw new Error('Session expired');
    const { password: _pw, ...pubUser } = acc;
    state.user = pubUser as User;
    return { success: true, data: state.user };
  }

  if (pathPart === '/auth/logout' && method === 'POST') {
    const headersObj = (options.headers as Record<string, string>) || {};
    const authHeader = headersObj.Authorization || headersObj.authorization || '';
    await callCustomerBridge('/customer/auth/logout', {
      method: 'POST',
      headers: authHeader ? { Authorization: authHeader } : {},
    }).catch(() => null);
    const tok = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (tok && typeof window !== 'undefined') {
      const sessions = JSON.parse(localStorage.getItem(CUSTOMER_SESSIONS_KEY) || '{}');
      delete sessions[tok];
      localStorage.setItem(CUSTOMER_SESSIONS_KEY, JSON.stringify(sessions));
    }
    return { success: true, data: null };
  }

  // ── ASTROLOGERS ─────────────────────────────────────────────────────────
  if (pathPart === '/astrologers' && method === 'GET') {
    let list = [...SEED_ASTROLOGERS];
    const apiBase = getCustomerApiBase();
    if (apiBase) {
      try {
        const res = await fetch(`${apiBase}/astrologers`);
        const bridged = await res.json().catch(() => null);
        if (res.ok && bridged?.success && Array.isArray(bridged.data)) {
          const seen = new Set<string>();
          const merged: any[] = [];
          for (const b of bridged.data) {
            seen.add(b.id);
            const seedMatch = SEED_ASTROLOGERS.find((s) => s.id === b.id);
            merged.push(seedMatch ? { ...seedMatch, ...b } : b);
          }
          for (const s of SEED_ASTROLOGERS) {
            if (!seen.has(s.id)) merged.push(s);
          }
          list = merged;
        }
      } catch {
        // Bridge unreachable, keep seed list
      }
    } else if (typeof window !== 'undefined') {
      try {
        const adminRaw = localStorage.getItem('astrotime_admin_standalone_v1');
        if (adminRaw) {
          const parsed = JSON.parse(adminRaw);
          if (Array.isArray(parsed?.astrologers)) {
            const approved = parsed.astrologers.filter((a: any) => a.is_verified);
            const seen = new Set<string>();
            const merged: any[] = [];
            for (const b of approved) {
              seen.add(b.id);
              const seedMatch = SEED_ASTROLOGERS.find((s) => s.id === b.id);
              merged.push(seedMatch ? { ...seedMatch, ...b } : b);
            }
            for (const s of SEED_ASTROLOGERS) {
              if (!seen.has(s.id)) merged.push(s);
            }
            list = merged;
          }
        }
      } catch {}
    }
    const search = (params.get('search') || '').toLowerCase();
    const spec = (params.get('specialization') || '').toLowerCase();
    const lang = (params.get('language') || '').toLowerCase();
    const isOnline = params.get('isOnline') === 'true';
    const muhurat = params.get('muhurat') === 'true' || params.get('is_muhurat_eligible') === 'true';
    const limit = Number(params.get('limit') || 50);

    if (search) {
      list = list.filter(
        (a) =>
          a.display_name.toLowerCase().includes(search) ||
          (a.bio || '').toLowerCase().includes(search) ||
          a.specializations.some((s) => s.toLowerCase().includes(search))
      );
    }
    if (spec && spec !== 'all') {
      list = list.filter((a) => a.specializations.some((s) => s.toLowerCase().includes(spec)));
    }
    if (lang) {
      list = list.filter((a) => a.languages.some((l) => l.toLowerCase().includes(lang)));
    }
    if (isOnline) {
      list = list.filter((a) => a.is_online);
    }
    if (muhurat) {
      list = list.filter((a) => a.is_muhurat_eligible);
    }
    return { success: true, data: list.slice(0, limit) };
  }

  if (pathPart.startsWith('/astrologers/') && method === 'GET') {
    const id = pathPart.replace('/astrologers/', '');
    if (id === 'me/earnings') {
      return {
        success: true,
        data: {
          earnings: { total_earned: 18400, available_balance: 6200, withdrawn_amount: 12200, pending_payout_amount: 0 },
          commissions: [],
          payoutRequests: [],
        },
      };
    }
    let found = SEED_ASTROLOGERS.find((a) => a.id === id);
    const apiBase = getCustomerApiBase();
    if (!found && apiBase) {
      try {
        const res = await fetch(`${apiBase}/astrologers`);
        const bridged = await res.json().catch(() => null);
        if (res.ok && bridged?.success && Array.isArray(bridged.data)) {
          found = bridged.data.find((a: any) => a.id === id);
        }
      } catch {
        // ignore
      }
    }
    return { success: true, data: found || SEED_ASTROLOGERS[0] };
  }

  // ── RAZORPAY CHECKOUT & WALLET (Backed by Real Backend API) ────────────
  if (
    pathPart === '/api/create-order' ||
    pathPart === '/api/verify-payment' ||
    pathPart.startsWith('/api/order-status/') ||
    pathPart.startsWith('/wallet/razorpay/') ||
    pathPart === '/chat/payments'
  ) {
    const headersObj = (options.headers as Record<string, string>) || {};
    const authHeader = headersObj.Authorization || headersObj.authorization || '';
    const base = getCustomerApiBase();
    if (!base) {
      throw new Error('Backend API URL is not configured for payment processing.');
    }
    const res = await fetch(`${base}${cleanUrl}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(authHeader ? { Authorization: authHeader } : {}),
      },
      body: method === 'GET' || method === 'HEAD' ? undefined : options.body,
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        payload?.error?.message ||
          payload?.error ||
          payload?.detail ||
          payload?.message ||
          `Payment request failed (${res.status})`
      );
    }
    return payload;
  }

  // ── WALLET ──────────────────────────────────────────────────────────────
  if (pathPart === '/wallet' && method === 'GET') {
    const headersObj = (options.headers as Record<string, string>) || {};
    const authHeader = headersObj.Authorization || headersObj.authorization || '';
    if (authHeader && !authHeader.includes('demo_')) {
      const bridged = await callCustomerBridge(cleanUrl, {
        method: 'GET',
        headers: { Authorization: authHeader },
      }).catch(() => ({ handled: false as const }));
      if (bridged.handled && bridged.data) return bridged.data;
    }
    return { success: true, data: state.wallet };
  }

  if (pathPart === '/wallet/transactions' && method === 'GET') {
    const headersObj = (options.headers as Record<string, string>) || {};
    const authHeader = headersObj.Authorization || headersObj.authorization || '';
    if (authHeader && !authHeader.includes('demo_')) {
      const bridged = await callCustomerBridge(cleanUrl, {
        method: 'GET',
        headers: { Authorization: authHeader },
      }).catch(() => ({ handled: false as const }));
      if (bridged.handled && bridged.data) return bridged.data;
    }
    return { success: true, data: state.transactions };
  }

  if (pathPart === '/wallet/recharge' && method === 'POST') {
    const amount = Number(body.amount || 0);
    if (amount <= 0) {
      throw new Error('Invalid recharge amount');
    }
    const newBalance = Number(state.wallet.balance) + amount;
    state.wallet.balance = newBalance;
    state.wallet.updated_at = new Date().toISOString();
    const tx: Transaction = {
      id: `tx_${Date.now()}`,
      wallet_id: state.wallet.id,
      amount,
      type: 'credit',
      purpose: 'Wallet Top-up',
      balance_after: newBalance,
      created_at: new Date().toISOString(),
    };
    state.transactions.unshift(tx);
    saveState(state);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('astro_wallet_updated', { detail: { balance: newBalance } }));
    }
    return { success: true, data: { wallet: state.wallet, transaction: tx } };
  }

  // ── POOJA & SHOP ────────────────────────────────────────────────────────
  if (pathPart === '/pooja/services' && method === 'GET') {
    return { success: true, data: SEED_POOJA_AND_SHOP };
  }

  if (pathPart.startsWith('/pooja/services/') && method === 'GET') {
    const slug = pathPart.replace('/pooja/services/', '');
    const found = SEED_POOJA_AND_SHOP.find((p) => p.slug === slug || p.id === slug) || SEED_POOJA_AND_SHOP[0];
    return { success: true, data: found };
  }

  if (pathPart === '/pooja/book' && method === 'POST') {
    const service =
      SEED_POOJA_AND_SHOP.find((s) => s.id === (body.poojaServiceId || body.pooja_service_id)) ||
      SEED_POOJA_AND_SHOP[0];
    const booking: PoojaBooking = {
      id: `pooja_${Date.now()}`,
      user_id: state.user.id,
      pooja_service_id: service.id,
      service_name: service.name,
      service_image: service.image_url,
      pandit_name: 'Pandit Radhe Mohan',
      booking_date: body.bookingDate || body.scheduled_date || new Date().toISOString().split('T')[0],
      booking_time: body.bookingTime || '09:00',
      address: body.address,
      city: body.city,
      state: body.state,
      pincode: body.pincode,
      gotra: body.gotra || 'Kashyapa',
      nakshatra: body.nakshatra,
      total_amount: service.price,
      status: 'confirmed',
      created_at: new Date().toISOString(),
    };
    state.poojaBookings.unshift(booking);
    saveState(state);
    return { success: true, data: booking };
  }

  if (pathPart === '/pooja/my-bookings' && method === 'GET') {
    return { success: true, data: state.poojaBookings };
  }

  // ── CONSULTATIONS & CHAT (Shared Real-Time Bridge) ─────────────────────
  if (
    typeof window !== 'undefined' &&
    (pathPart.startsWith('/consultations') || pathPart.startsWith('/chat/'))
  ) {
    const bridgeBase =
      normalizeApiUrl(process.env.NEXT_PUBLIC_CHAT_API_URL) ||
      getCustomerApiBase();
    if (bridgeBase) {
      try {
      let forwardBody = options.body;
      if (pathPart === '/consultations' && method === 'POST') {
        const astroId = body.astrologerId || body.astrologer_id || SEED_ASTROLOGERS[0].id;
        const astro = SEED_ASTROLOGERS.find((a) => a.id === astroId) || SEED_ASTROLOGERS[0];
        forwardBody = JSON.stringify({
          ...body,
          astrologerId: astro.id,
          astrologerName: astro.display_name,
          ratePerMinute: astro.per_minute_rate,
          customerId: state.user.id,
          customerName: state.user.fullName || state.user.full_name || 'Seeker',
        });
      }
      const resp = await fetch(`${bridgeBase}${cleanUrl}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-Actor-Role': 'customer',
          'X-Actor-Id': state.user.id,
          'X-Actor-Name': state.user.fullName || 'Seeker',
        },
        body: method === 'GET' || method === 'HEAD' ? undefined : forwardBody,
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
  if (pathPart === '/consultations' && method === 'POST') {
    const astroId = body.astrologerId || body.astrologer_id || SEED_ASTROLOGERS[0].id;
    const astro = SEED_ASTROLOGERS.find((a) => a.id === astroId) || SEED_ASTROLOGERS[0];
    const now = new Date().toISOString();
    const cons: Consultation = {
      id: `cons_${Date.now()}`,
      user_id: state.user.id,
      astrologer_id: astro.id,
      astrologer_name: astro.display_name,
      astrologer_avatar: astro.avatar_url,
      type: body.type || 'chat',
      state: 'ACTIVE',
      rate_per_minute: astro.per_minute_rate,
      start_time: now,
      astrologer_joined_at: now,
      customer_name: state.user.fullName || 'Seeker',
      created_at: now,
    };
    state.consultations.unshift(cons);
    state.messagesByConsultation[cons.id] = [
      {
        id: `msg_welcome_${Date.now()}`,
        consultationId: cons.id,
        senderId: astro.id,
        senderRole: 'astrologer',
        content: `Namaste ${state.user.fullName || 'Seeker'}! I am ${astro.display_name}. Please share your birth details or question so I can guide you.`,
        messageType: 'text',
        createdAt: now,
      },
    ];
    saveState(state);
    return { success: true, data: cons };
  }

  if (pathPart === '/consultations/history' && method === 'GET') {
    return { success: true, data: state.consultations };
  }

  if (pathPart.match(/^\/consultations\/[^/]+\/end$/) && method === 'POST') {
    const id = pathPart.split('/')[2];
    const cons = state.consultations.find((c) => c.id === id);
    const durSec = Number(body.durationSeconds || 60);
    const mins = Math.max(1, Math.ceil(durSec / 60));
    const charge = cons ? mins * Number(cons.rate_per_minute || 25) : 25;
    if (cons) {
      cons.state = 'ENDED';
      cons.end_time = new Date().toISOString();
      cons.total_amount = charge;
    }
    if (state.wallet.balance >= charge) {
      state.wallet.balance = Number((state.wallet.balance - charge).toFixed(2));
      state.transactions.unshift({
        id: `tx_cons_${Date.now()}`,
        wallet_id: state.wallet.id,
        amount: charge,
        type: 'debit',
        purpose: `Consultation with ${cons?.astrologer_name || 'Astrologer'}`,
        balance_after: state.wallet.balance,
        created_at: new Date().toISOString(),
      });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('astro_wallet_updated', { detail: { balance: state.wallet.balance } }));
      }
    }
    saveState(state);
    return { success: true, data: cons, billing: { total_amount: charge } };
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
      senderRole: 'customer',
      content: body.content,
      mediaUrl: body.mediaUrl,
      messageType: body.messageType || 'text',
      createdAt: new Date().toISOString(),
    };
    if (!state.messagesByConsultation[consId]) {
      state.messagesByConsultation[consId] = [];
    }
    state.messagesByConsultation[consId].push(msg);

    // Schedule an interactive simulated astrologer reply
    const cons = state.consultations.find((c) => c.id === consId);
    const replyText = ASTROLOGER_REPLIES[state.messagesByConsultation[consId].length % ASTROLOGER_REPLIES.length];
    const replyMsg: ChatMessage = {
      id: `msg_astro_${Date.now() + 1}`,
      consultationId: consId,
      senderId: cons?.astrologer_id || SEED_ASTROLOGERS[0].id,
      senderRole: 'astrologer',
      content: replyText,
      messageType: 'text',
      createdAt: new Date(Date.now() + 900).toISOString(),
    };
    state.messagesByConsultation[consId].push(replyMsg);
    saveState(state);

    if (typeof window !== 'undefined') {
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('astro_chat_reply', { detail: replyMsg }));
      }, 900);
    }
    return { success: true, data: msg };
  }

  // ── USERS & NOTIFICATIONS & KUNDLIS ─────────────────────────────────────
  if (pathPart === '/users/profile' && method === 'PUT') {
    state.user = {
      ...state.user,
      fullName: body.fullName || state.user.fullName,
      full_name: body.fullName || state.user.full_name,
      avatarUrl: body.avatarUrl ?? state.user.avatarUrl,
      avatar_url: body.avatarUrl ?? state.user.avatar_url,
    };
    saveState(state);
    return { success: true, data: state.user };
  }

  if (pathPart === '/users/kundlis' && method === 'GET') {
    return { success: true, data: state.savedKundlis };
  }

  if (pathPart === '/users/kundlis' && method === 'POST') {
    const entry = { id: `kundli_${Date.now()}`, ...body, created_at: new Date().toISOString() };
    state.savedKundlis.unshift(entry);
    saveState(state);
    return { success: true, data: entry };
  }

  if (pathPart === '/users/notifications' && method === 'GET') {
    return { success: true, data: state.notifications };
  }

  if (pathPart === '/users/notifications/read-all' && method === 'PUT') {
    state.notifications = state.notifications.map((n) => ({ ...n, is_read: true }));
    saveState(state);
    return { success: true, data: state.notifications };
  }

  if (pathPart.match(/^\/users\/notifications\/[^/]+\/read$/) && method === 'PUT') {
    const id = pathPart.split('/')[3];
    state.notifications = state.notifications.map((n) => (n.id === id ? { ...n, is_read: true } : n));
    saveState(state);
    return { success: true, data: null };
  }

  if (pathPart === '/users/me' && method === 'DELETE') {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
    }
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
