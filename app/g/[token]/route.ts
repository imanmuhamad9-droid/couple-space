import { NextResponse } from 'next/server'
import { COOKIE, konfigurasi, nilaiCookie, samaWaktu, UMUR_COOKIE } from '@/lib/sesi'

// Link rahasia untuk tamu: cocok dengan GANTIAN_TOKEN -> sesi tamu (hanya menu Gantian).
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const k = konfigurasi()
  const { token } = await params
  if (!k.lengkap || !k.token || !samaWaktu(token, k.token)) return new Response('Not found', { status: 404 })

  const res = NextResponse.redirect(new URL('/gantian', req.url))
  res.cookies.set(COOKIE, await nilaiCookie('tamu', k), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: UMUR_COOKIE,
  })
  return res
}
