// Peran pengguna di sisi server (Server Component, Server Action, route handler).
import { cookies } from 'next/headers'
import { COOKIE, peranDariCookie, type Peran } from './sesi'

export async function ambilPeran(): Promise<Peran | null> {
  return peranDariCookie((await cookies()).get(COOKIE)?.value)
}

export async function wajibPemilik(): Promise<void> {
  if ((await ambilPeran()) !== 'pemilik') throw new Error('Tidak diizinkan. Masuk dulu.')
}
