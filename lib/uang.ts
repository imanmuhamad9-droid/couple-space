import { formatTanggalSingkat } from './format'
import type { Transaksi } from './types'

/** Gajian setiap tanggal 25. Jika jatuh di akhir pekan, maju ke hari kerja sebelumnya (Jumat 24 atau 23). */
const HARI_GAJIAN = 25

const pad = (n: number) => String(n).padStart(2, '0')

/** Tambah/kurang hari pada tanggal ISO (YYYY-MM-DD). */
export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Tanggal gajian untuk bulan `m` (1-12). Hari libur nasional tidak dihitung, hanya Sabtu dan Minggu. */
export function tanggalGajian(y: number, m: number): string {
  const hari = new Date(Date.UTC(y, m - 1, HARI_GAJIAN)).getUTCDay() // 0 = Minggu, 6 = Sabtu
  const tgl = hari === 6 ? HARI_GAJIAN - 1 : hari === 0 ? HARI_GAJIAN - 2 : HARI_GAJIAN
  return `${y}-${pad(m)}-${pad(tgl)}`
}

/** Satu periode gajian: dari hari gajian sampai sehari sebelum gajian bulan berikutnya. */
export type Periode = { y: number; m: number; start: string; end: string }

function normal(y: number, m: number) {
  const t = y * 12 + (m - 1)
  return { y: Math.floor(t / 12), m: (t % 12) + 1 }
}

/** Periode yang dimulai pada gajian bulan `m` (boleh di luar 1-12, akan disesuaikan). */
export function periode(y: number, m: number): Periode {
  const a = normal(y, m)
  const b = normal(y, m + 1)
  return { ...a, start: tanggalGajian(a.y, a.m), end: addDays(tanggalGajian(b.y, b.m), -1) }
}

/** Periode yang memuat tanggal ini. Hari gajian itu sendiri sudah masuk periode baru. */
export function periodeDari(iso: string): Periode {
  const y = Number(iso.slice(0, 4))
  const m = Number(iso.slice(5, 7))
  return iso >= tanggalGajian(y, m) ? periode(y, m) : periode(y, m - 1)
}

export const geser = (p: Periode, delta: number): Periode => periode(p.y, p.m + delta)

/** "25 Nov – 24 Des 2026" (tahun awal ikut tampil jika periodenya melewati pergantian tahun). */
export function labelPeriode(p: Periode): string {
  const sy = p.start.slice(0, 4)
  const ey = p.end.slice(0, 4)
  return `${formatTanggalSingkat(p.start)}${sy !== ey ? ` ${sy}` : ''} – ${formatTanggalSingkat(p.end)} ${ey}`
}

/**
 * Perubahan saldo akibat satu transaksi. `dompetId` null = total semua dompet:
 * pindah dana tidak mengubah total, hanya menggeser uang antar dompet.
 */
export function perubahan(t: Transaksi, dompetId: string | null): number {
  if (t.jenis === 'pindah') {
    if (dompetId === null) return 0
    return (t.tujuanId === dompetId ? t.jumlah : 0) - (t.dompetId === dompetId ? t.jumlah : 0)
  }
  if (dompetId !== null && t.dompetId !== dompetId) return 0
  return t.jenis === 'masuk' ? t.jumlah : -t.jumlah
}

/** Apakah transaksi ini tampil di riwayat dompet tersebut (null = semua dompet)? */
export function milikDompet(t: Transaksi, dompetId: string | null): boolean {
  return dompetId === null || t.dompetId === dompetId || t.tujuanId === dompetId
}

/**
 * Saldo = semua perubahan sejak awal (tidak di-reset tiap periode). Masuk/keluar hanya untuk periode `p`
 * dan tidak menghitung pindah dana. `dompetId` null = semua dompet.
 */
export function ringkasan(items: Transaksi[], p?: Periode, dompetId: string | null = null) {
  let saldo = 0
  let masuk = 0
  let keluar = 0
  for (const t of items) {
    saldo += perubahan(t, dompetId)
    if (p && t.jenis !== 'pindah' && (dompetId === null || t.dompetId === dompetId)) {
      if (t.tanggal >= p.start && t.tanggal <= p.end) {
        if (t.jenis === 'masuk') masuk += t.jumlah
        else keluar += t.jumlah
      }
    }
  }
  return { saldo, masuk, keluar }
}

/** Selisih hari antara dua tanggal ISO (b - a). */
export function selisihHari(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
}

/** Yang dihitung ke jatah: semua kecuali pengeluaran kewajiban. */
const jajan = (items: Transaksi[]) => items.filter((t) => !t.kewajiban)

/**
 * Jatah satu dompet pada periode `p`: terpakai = uang keluar dompet itu (pindah dana tidak dihitung).
 * `perHari` (sisa jatah dibagi sisa hari, termasuk hari ini) hanya untuk periode yang sedang berjalan
 * dan selama jatah belum habis.
 */
export function jatahInfo(items: Transaksi[], p: Periode, dompetId: string, jatah: number, today: string) {
  const terpakai = ringkasan(jajan(items), p, dompetId).keluar
  const sisa = jatah - terpakai
  const berjalan = today >= p.start && today <= p.end
  const sisaHari = berjalan ? selisihHari(today, p.end) + 1 : 0
  return {
    terpakai,
    sisa,
    lewat: sisa < 0,
    persen: Math.min(100, (terpakai / jatah) * 100),
    sisaHari,
    perHari: berjalan && sisa > 0 ? Math.floor(sisa / sisaHari) : null,
  }
}

export type Status = 'aman' | 'dekat' | 'lewat'

/** Hampir habis = sudah 80% dari yang boleh dipakai. */
function status(terpakai: number, boleh: number): Status {
  if (terpakai > boleh) return 'lewat'
  return boleh > 0 && terpakai >= boleh * 0.8 ? 'dekat' : 'aman'
}

/**
 * Dompet bulanan: batas harian = uang yang ada di dompet (sebelum hari ini) dibagi sisa hari,
 * termasuk hari ini. Jatah periode tidak dipakai; yang menentukan adalah saldo sungguhan, jadi uang
 * yang tersisa selalu cukup sampai akhir periode. Boros menurunkan batas, hemat menaikkannya.
 * Saldo habis = batas 0, tidak pernah minus. Hanya untuk periode yang sedang berjalan.
 */
export function bulananHarian(items: Transaksi[], p: Periode, dompetId: string, today: string) {
  const sisaHari = Math.max(1, selisihHari(today, p.end) + 1)
  // Uang yang tersedia pagi ini: semua sampai kemarin, plus uang masuk hari ini (mis. gajian).
  // Pengeluaran hari ini baru mengurangi batas besok.
  const saldoSebelum = ringkasan(
    items.filter((t) => t.tanggal < today || (t.tanggal === today && t.jenis !== 'keluar')),
    undefined,
    dompetId,
  ).saldo
  const batas = Math.max(0, Math.floor(saldoSebelum / sisaHari))
  const terpakai = ringkasan(jajan(items), { ...p, start: today, end: today }, dompetId).keluar
  return { batas, terpakai, sisa: batas - terpakai, persen: batas > 0 ? Math.min(100, (terpakai / batas) * 100) : 100, status: status(terpakai, batas) }
}

/**
 * Dompet liburan: budget untuk `hari` hari. Hari pertama = hari pertama ada pengeluaran dari dompet ini.
 * Pengeluaran liburan yang sudah ditutup (`liburanSelesai`) tidak dihitung.
 * Sisa tiap hari DIBAWA ke hari berikutnya: yang boleh dipakai sampai hari ini = budget/hari x hari ke-n.
 */
export function liburanInfo(items: Transaksi[], dompetId: string, budget: number, hari: number, today: string) {
  let terpakai = 0
  let awal: string | null = null
  for (const t of items) {
    if (t.jenis !== 'keluar' || t.dompetId !== dompetId || t.liburanSelesai) continue
    terpakai += t.jumlah
    if (!awal || t.tanggal < awal) awal = t.tanggal
  }
  const hariKe = awal ? Math.min(hari, Math.max(1, selisihHari(awal, today) + 1)) : 1
  const bolehSampaiIni = Math.floor((budget * hariKe) / hari)
  return {
    terpakai,
    hariKe,
    perHari: Math.floor(budget / hari),
    sisaTotal: budget - terpakai,
    bolehHariIni: bolehSampaiIni - terpakai, // bisa negatif = sudah kelewat
    persen: Math.min(100, (terpakai / budget) * 100),
    status: status(terpakai, bolehSampaiIni),
  }
}

/** Seperti `totalHarian`, tetapi per bulan untuk rentang `dari`–`sampai`. `tanggal` = tanggal 1. */
export function totalBulanan(
  items: Transaksi[],
  jenis: 'masuk' | 'keluar',
  dompetId: string | null,
  dari: string,
  sampai: string,
) {
  const y = Number(dari.slice(0, 4))
  const m = Number(dari.slice(5, 7))
  const banyak = (Number(sampai.slice(0, 4)) - y) * 12 + Number(sampai.slice(5, 7)) - m + 1
  return Array.from({ length: banyak }, (_, i) => {
    const b = normal(y, m + i)
    const bulan = `${b.y}-${pad(b.m)}`
    const jumlah = items.reduce((s, t) => {
      const masukHitungan =
        t.tanggal.startsWith(bulan) && t.tanggal >= dari && t.tanggal <= sampai && t.jenis === jenis && (dompetId === null || t.dompetId === dompetId)
      return masukHitungan ? s + t.jumlah : s
    }, 0)
    return { tanggal: `${bulan}-01`, jumlah }
  })
}

/** Total uang masuk atau keluar per hari selama `n` hari sampai `today` (pindah dana tidak dihitung). */
export function totalHarian(
  items: Transaksi[],
  jenis: 'masuk' | 'keluar',
  dompetId: string | null,
  today: string,
  n = 7,
) {
  return Array.from({ length: n }, (_, i) => {
    const tanggal = addDays(today, i - n + 1)
    const jumlah = items.reduce(
      (s, t) => (t.tanggal === tanggal && t.jenis === jenis && (dompetId === null || t.dompetId === dompetId) ? s + t.jumlah : s),
      0,
    )
    return { tanggal, jumlah }
  })
}
