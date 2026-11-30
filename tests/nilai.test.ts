import { describe, expect, it } from 'vitest'
import { adaCatatan, ubahCatatan, aspekUntuk, rataRata, tulisNilai } from '../lib/nilai'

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

describe('catatan siap pakai', () => {
  it('ditambah dengan koma, ditekan lagi dibuang, ketikan sendiri tetap', () => {
    const a = ubahCatatan('Kopinya mantap', 'Enak')
    expect(a).toBe('Kopinya mantap, Enak')
    expect(adaCatatan(a, 'enak')).toBe(true)
    expect(ubahCatatan(a, 'Enak')).toBe('Kopinya mantap')
    expect(ubahCatatan('', 'Oke')).toBe('Oke')
  })
})
