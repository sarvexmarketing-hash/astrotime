'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'

export async function login(formData: FormData) {
  const email = formData.get('email') as string
  const password = formData.get('password') as string

  if (!email || !password) {
    return { error: 'Email and password are required' }
  }

  const demoToken = 'demo_local_token_admin'
  const cookieStore = await cookies()
  cookieStore.set('astro_access_token', demoToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24,
  })

  return { success: true, accessToken: demoToken }
}

export async function logout() {
  const cookieStore = await cookies()
  cookieStore.delete('astro_access_token')
  revalidatePath('/', 'layout')
  redirect('/admin/login')
}
