/** Penilaian satu kunjungan: bintang 1-5 per aspek. Aspek yang tidak dinilai tidak disimpan. */
export type Nilai = Record<string, number>

const MAKAN = ['Rasa', 'Kenyamanan', 'Kebersihan']
const ALAM = ['Pemandangan', 'Akses', 'Kebersihan']
const ASPEK: Record<string, string[]> = {
  'Coffee shop': MAKAN,
  'Tempat makan': MAKAN,
  Jajan: MAKAN,
  'Healing alam': ALAM,
  'Spot aesthetic': ALAM,
  Penginapan: ['Kamar', 'Kamar mandi', 'Kebersihan'],
}

export const aspekUntuk = (kategori: string) => ASPEK[kategori] ?? ['Kenyamanan', 'Pelayanan', 'Kebersihan']

export function rataRata(angka: number[]): number | null {
  return angka.length ? angka.reduce((a, b) => a + b, 0) / angka.length : null
}

/** Nilai satu tempat: rata-rata dari rata-rata tiap kunjungan. */
export const nilaiTempat = (ulasan: { nilai: Nilai }[] = []) =>
  rataRata(ulasan.flatMap((u) => rataRata(Object.values(u.nilai)) ?? []))

/** 4.333 -> "4,3" */
export const tulisNilai = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 1 })

const bagian = (catatan: string) => catatan.split(',').map((x) => x.trim()).filter(Boolean)

export const adaCatatan = (catatan: string, kata: string) =>
  bagian(catatan).some((x) => x.toLowerCase() === kata.toLowerCase())

/** Tambahkan `kata` ke catatan (dipisah koma), atau buang kalau sudah ada. */
export function ubahCatatan(catatan: string, kata: string): string {
  const isi = bagian(catatan)
  const baru = adaCatatan(catatan, kata) ? isi.filter((x) => x.toLowerCase() !== kata.toLowerCase()) : [...isi, kata]
  const hasil = baru.join(', ')
  return hasil.length > 500 ? catatan : hasil
}

/** Gradasi bintang: 1 merah, makin tinggi makin hangat, 5 emas. */
const WARNA_BINTANG = ['#dc2626', '#ea580c', '#f97316', '#e8930c', '#d4a017']

export const warnaBintang = (n: number) => WARNA_BINTANG[Math.min(5, Math.max(1, Math.round(n))) - 1]
