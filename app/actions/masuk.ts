'use server'

import { cookies } from 'next/headers'
import { COOKIE, hmac, konfigurasi, nilaiCookie, samaWaktu, UMUR_COOKIE } from '@/lib/sesi'
import type { Result } from '@/lib/types'

/** Masuk sebagai pemilik dengan password. Salah = tunggu sebentar dulu, supaya menebak lambat. */
export async function masuk(password: string): Promise<Result> {
  const k = konfigurasi()
  if (!k.lengkap) {
    return { ok: false, error: 'Server belum diatur: isi APP_PASSWORD dan SESSION_SECRET (min. 16 karakter).' }
  }
  const [a, b] = await Promise.all([hmac(String(password), k.rahasia), hmac(k.password, k.rahasia)])
  if (!samaWaktu(a, b)) {
    await new Promise((r) => setTimeout(r, 800))
    return { ok: false, error: 'Password salah.' }
  }
  ;(await cookies()).set(COOKIE, await nilaiCookie('pemilik', k), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: UMUR_COOKIE,
  })
  return { ok: true, data: undefined }
}
