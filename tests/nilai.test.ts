import { describe, expect, it } from 'vitest'
import { aspekUntuk, rataRata, tulisNilai } from '../lib/nilai'

describe('penilaian', () => {
  it('aspek mengikuti kategori', () => {
    expect(aspekUntuk('Coffee shop')[0]).toBe('Rasa')
    expect(aspekUntuk('Penginapan')).toContain('Kamar mandi')
    expect(aspekUntuk('Belanja')).toContain('Pelayanan')
  })
  it('rata-rata hanya dari yang diisi', () => {
    expect(rataRata([])).toBeNull()
    expect(tulisNilai(rataRata([5, 4, 4])!)).toBe('4,3')
  })
})
