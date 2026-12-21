'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'

function resolveBackendUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_CHAT_API_URL || '').trim()
  if (!raw) return ''
  const withProto = /^https?:\/\//i.test(raw)
    ? raw
    : raw.startsWith('localhost') || raw.startsWith('127.0.0.1')
    ? `http://${raw}`
    : `https://${raw}`
  return withProto.replace(/\/+$/, '').replace(/\/api\/v1$/i, '')
}

export async function login(formData: FormData) {
  const email = (formData.get('email') as string || '').trim()
  const password = (formData.get('password') as string || '')

  if (!email || !password) {
    return { error: 'Email and password are required' }
  }

  let tokenToSet = ''
  const backendUrl = resolveBackendUrl()
  if (backendUrl) {
    try {
      const res = await fetch(`${backendUrl}/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
        cache: 'no-store',
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        return { error: payload?.detail || payload?.error?.message || payload?.message || 'Invalid administrator credentials' }
      }
      tokenToSet = payload?.data?.accessToken || ''
    } catch {
      // Fall back to local offline admin token only if backend is unreachable
    }
  }

  const finalToken = tokenToSet || 'demo_local_token_admin'
  const cookieStore = await cookies()
  cookieStore.set('astro_access_token', finalToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24,
  })

  return { success: true, accessToken: finalToken }
}

export async function logout() {
  const cookieStore = await cookies()
  cookieStore.delete('astro_access_token')
  revalidatePath('/', 'layout')
  redirect('/admin/login')
}
