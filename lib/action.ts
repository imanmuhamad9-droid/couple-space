import { ZodError } from 'zod'
import { ambilPeran, wajibPemilik } from './peran'
import type { Peran } from './sesi'
import type { Result } from './types'

function hasil(e: unknown): { ok: false; error: string } {
  if (e instanceof ZodError) return { ok: false, error: e.issues[0]?.message ?? 'Data tidak valid.' }
  return { ok: false, error: e instanceof Error ? e.message : 'Terjadi kesalahan.' }
}

/**
 * Bungkus Server Action milik pemilik: kembalikan { ok, data } atau { ok:false, error } tanpa melempar.
 * Tamu (link Gantian) ditolak di sini, jadi setiap aksi yang memakai `run` aman tanpa cek tambahan.
 */
export async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    await wajibPemilik()
    return { ok: true, data: await fn() }
  } catch (e) {
    return hasil(e)
  }
}

/** Seperti `run`, tetapi boleh dipanggil pemilik maupun tamu. `fn` menerima peran pemanggil. */
export async function runGantian<T>(fn: (peran: Peran) => Promise<T>): Promise<Result<T>> {
  try {
    const peran = await ambilPeran()
    if (!peran) throw new Error('Tidak diizinkan. Masuk dulu.')
    return { ok: true, data: await fn(peran) }
  } catch (e) {
    return hasil(e)
  }
}

/** Lempar error jika respons Supabase gagal. */
export function must<T extends { error: { message: string } | null }>(res: T): T {
  if (res.error) throw new Error(res.error.message)
  return res
}
