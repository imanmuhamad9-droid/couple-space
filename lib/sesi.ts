// Sesi tanpa database: cookie berisi peran + tanda tangan HMAC. Dipakai proxy dan Server Action.
// Tanda tangan memuat password (pemilik) atau token link (tamu), jadi mengganti salah satunya
// langsung membuat semua sesi lama tidak berlaku.

export type Peran = 'pemilik' | 'tamu'

export const COOKIE = 'sesi'
export const UMUR_COOKIE = 60 * 60 * 24 * 180

const enc = new TextEncoder()

export async function hmac(pesan: string, kunci: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', enc.encode(kunci), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const tanda = await crypto.subtle.sign('HMAC', k, enc.encode(pesan))
  return [...new Uint8Array(tanda)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Perbandingan yang waktunya tidak bergantung pada letak selisihnya. */
export function samaWaktu(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let beda = 0
  for (let i = 0; i < a.length; i++) beda |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return beda === 0
}

export function konfigurasi() {
  const password = process.env.APP_PASSWORD ?? ''
  const rahasia = process.env.SESSION_SECRET ?? ''
  const token = process.env.GANTIAN_TOKEN ?? ''
  return {
    password,
    rahasia,
    // Link tamu hanya aktif kalau tokennya cukup panjang untuk tidak bisa ditebak.
    token: token.length >= 16 ? token : '',
    // Produksi selalu dikunci. Lokal terbuka selama APP_PASSWORD belum diisi.
    wajib: process.env.NODE_ENV === 'production' || password !== '',
    lengkap: password !== '' && rahasia.length >= 16,
  }
}

export async function nilaiCookie(peran: Peran, k = konfigurasi()): Promise<string> {
  const isi = peran === 'pemilik' ? `pemilik:${k.password}` : `tamu:${k.token}`
  return `${peran}.${await hmac(isi, k.rahasia)}`
}

export async function peranDariCookie(nilai: string | undefined): Promise<Peran | null> {
  const k = konfigurasi()
  if (!k.wajib) return 'pemilik'
  if (!k.lengkap || !nilai) return null
  const peran = nilai.split('.')[0]
  if (peran !== 'pemilik' && peran !== 'tamu') return null
  if (peran === 'tamu' && !k.token) return null
  return samaWaktu(nilai, await nilaiCookie(peran, k)) ? peran : null
}
