import { describe, expect, it } from 'vitest'
import { semuaBaris } from '../lib/semua-baris'

const tabel = (n: number) => {
  const rows = Array.from({ length: n }, (_, i) => i)
  return async (dari: number, sampai: number) => ({ data: rows.slice(dari, sampai + 1), error: null })
}

describe('semuaBaris', () => {
  it('mengambil lebih dari 1000 baris tanpa dobel', async () => {
    const { data } = await semuaBaris(tabel(2500))
    expect(data).toHaveLength(2500)
    expect(new Set(data).size).toBe(2500)
  })
  it('pas kelipatan 1000 tetap selesai', async () => expect((await semuaBaris(tabel(2000))).data).toHaveLength(2000))
  it('kosong', async () => expect((await semuaBaris(tabel(0))).data).toEqual([]))
  it('meneruskan error', async () => {
    const r = await semuaBaris(async () => ({ data: null, error: { message: 'putus' } }))
    expect(r.error?.message).toBe('putus')
  })
})
