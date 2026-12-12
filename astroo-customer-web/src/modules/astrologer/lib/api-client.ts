import { handleMockRequest } from './mock-store';

export class ApiError extends Error {
  constructor(public status: number, message: string, public data?: any) {
    super(message);
    this.name = 'ApiError';
  }
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  if (localStorage.getItem('astro_astrologer_logged_out') === '1') return null;
  const local = localStorage.getItem('astro_astrologer_token') || localStorage.getItem('astro_access_token');
  if (local) return local;
  const match = document.cookie.match(/(^|;)\s*(?:astro_astrologer_token|astro_access_token)\s*=\s*([^;]+)/);
  if (match) return decodeURIComponent(match[2]);
  return null;
}

export function setToken(token: string): void {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('astro_astrologer_logged_out');
    localStorage.setItem('astro_astrologer_token', token);
    localStorage.setItem('astro_access_token', token);
    document.cookie = `astro_astrologer_token=${token}; path=/; max-age=86400; SameSite=Lax`;
    document.cookie = `astro_access_token=${token}; path=/; max-age=86400; SameSite=Lax`;
  }
}

export function clearToken(): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem('astro_astrologer_logged_out', '1');
    localStorage.removeItem('astro_astrologer_token');
    localStorage.removeItem('astro_access_token');
    document.cookie = `astro_astrologer_token=; path=/; max-age=0; SameSite=Lax`;
    document.cookie = `astro_access_token=; path=/; max-age=0; SameSite=Lax`;
  }
}

async function request<T = any>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> || {}),
  };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }
  return handleMockRequest(endpoint, { ...options, headers }) as Promise<T>;
}

export const api = {
  get: <T = any>(endpoint: string, options?: RequestInit) => request<T>(endpoint, { ...options, method: 'GET' }),
  post: <T = any>(endpoint: string, body?: any, options?: RequestInit) =>
    request<T>(endpoint, {
      ...options,
      method: 'POST',
      body: body instanceof FormData ? body : JSON.stringify(body),
    }),
  put: <T = any>(endpoint: string, body?: any, options?: RequestInit) =>
    request<T>(endpoint, {
      ...options,
      method: 'PUT',
      body: body instanceof FormData ? body : JSON.stringify(body),
    }),
  delete: <T = any>(endpoint: string, options?: RequestInit) => request<T>(endpoint, { ...options, method: 'DELETE' }),
};
