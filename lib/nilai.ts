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
