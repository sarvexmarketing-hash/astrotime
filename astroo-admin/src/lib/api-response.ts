import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

export interface ApiResponse<T = any> {
  success: boolean;
  data: T | null;
  error: {
    code: string;
    message: string;
  } | null;
}

export function apiSuccess<T>(data: T, status = 200) {
  return NextResponse.json<ApiResponse<T>>(
    {
      success: true,
      data,
      error: null,
    },
    { status }
  );
}

export function apiError(code: string, message: string, status = 400) {
  return NextResponse.json<ApiResponse<null>>(
    {
      success: false,
      data: null,
      error: {
        code,
        message,
      },
    },
    { status }
  );
}

export async function getAuthenticatedUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get('astro_access_token')?.value;
  if (!token) return null;

  return {
    id: 'admin-demo-001',
    email: 'admin@astroo.com',
    fullName: 'AstroTime Admin',
    role: 'admin',
  };
}
