// Hitungan menu Cicilan (murni, tanpa database). Bulan selalu "YYYY-MM", nominal rupiah bulat.
import { geserBulan } from './format'
import type { Transaksi } from './types'

export const JENIS = { cc: 'Kartu kredit', paylater: 'Paylater', kta: 'KTA / pinjaman', other: 'Lainnya' } as const
export type Jenis = keyof typeof JENIS

export type Aturan = {
  interestPct: number
  minPct: number
  minFloor: number
  minWithInstallments: boolean
  lateFeePct: number
  lateFeeMin: number
  lateFeeMax: number
}

// Minimum 5% dan denda 1% mengikuti relaksasi BI sampai 31 Des 2026; periksa tarif resmi setelahnya.
export const PRESET: { nama: string; aturan: Aturan }[] = [
  { nama: 'BCA', aturan: { interestPct: 1.75, minPct: 5, minFloor: 0, minWithInstallments: true, lateFeePct: 1, lateFeeMin: 0, lateFeeMax: 100_000 } },
  { nama: 'CIMB Niaga', aturan: { interestPct: 1.75, minPct: 5, minFloor: 50_000, minWithInstallments: false, lateFeePct: 1, lateFeeMin: 75_000, lateFeeMax: 100_000 } },
  { nama: 'Tanpa aturan', aturan: { interestPct: 0, minPct: 0, minFloor: 0, minWithInstallments: false, lateFeePct: 0, lateFeeMin: 0, lateFeeMax: 0 } },
]

export type Bucket = Aturan & {
  id: string
  name: string
  kind: Jenis
  dueDay: number
  statementMonth: string | null
  statementTotal: number | null
  minPayment: number | null
  payNote: string | null
}

export type Item = {
  id: string
  groupId: string
  name: string
  principal: number
  ratePct: number
  tenor: number
  monthlyAmount: number
  startMonth: string
  trackFrom: string | null
  note: string | null
}

export type Bayar = { id: string; groupId: string; month: string; amount: number; porsiCicilan: number; paidOn: string }

const urutan = (bulan: string) => Number(bulan.slice(0, 4)) * 12 + Number(bulan.slice(5, 7)) - 1
const jumlahkan = (n: number[]) => n.reduce((s, x) => s + x, 0)

/** Cicilan per bulan dengan bunga flat. 0 bila harga atau tenor kosong. */
export function calcMonthly(principal: number, tenor: number, ratePct: number): number {
  if (principal <= 0 || tenor <= 0) return 0
  return Math.round(principal / tenor + (principal * ratePct) / 100)
}

/** Urutan cicilan 1..tenor pada bulan itu, 0 bila belum mulai atau sudah selesai. */
export function installmentNo(item: Pick<Item, 'startMonth' | 'tenor'>, bulan: string): number {
  const n = urutan(bulan) - urutan(item.startMonth) + 1
  return n >= 1 && n <= item.tenor ? n : 0
}

/** Cicilan sebelum bulan ini dianggap sudah dibayar. */
export const trackStart = (i: Pick<Item, 'startMonth' | 'trackFrom'>) =>
  i.trackFrom && i.trackFrom > i.startMonth ? i.trackFrom : i.startMonth

export const dueIn = (items: Item[], bulan: string) =>
  jumlahkan(items.filter((i) => installmentNo(i, bulan)).map((i) => i.monthlyAmount))

/** Total cicilan terlacak sampai dan termasuk bulan itu. */
export function cumDue(items: Item[], bulan: string): number {
  return jumlahkan(
    items.map((i) => {
      const akhir = geserBulan(i.startMonth, i.tenor - 1)
      const sampai = bulan < akhir ? bulan : akhir
      const banyak = urutan(sampai) - urutan(trackStart(i)) + 1
      return Math.max(0, banyak) * i.monthlyAmount
    }),
  )
}

const cumPaid = (bayar: Bayar[], bulan: string) => jumlahkan(bayar.filter((p) => p.month <= bulan).map((p) => p.porsiCicilan))

export function rencanaBulan(items: Item[], bayar: Bayar[], bulan: string) {
  const lalu = geserBulan(bulan, -1)
  return {
    carry: Math.max(0, cumDue(items, lalu) - cumPaid(bayar, lalu)),
    due: dueIn(items, bulan),
    payable: Math.max(0, cumDue(items, bulan) - cumPaid(bayar, bulan)),
  }
}

/** Tanggal jatuh tempo, dibatasi hari terakhir bulan. */
export function jatuhTempo(bulan: string, dueDay: number): string {
  const terakhir = new Date(Date.UTC(Number(bulan.slice(0, 4)), Number(bulan.slice(5, 7)), 0)).getUTCDate()
  return `${bulan}-${String(Math.min(dueDay, terakhir)).padStart(2, '0')}`
}

export function activeMonth(b: Pick<Bucket, 'statementMonth' | 'statementTotal'>, bulanIni: string): string {
  return b.statementTotal && b.statementMonth && b.statementMonth >= bulanIni ? b.statementMonth : bulanIni
}

/** Porsi pembayaran yang melunasi cicilan: di bulan lembar tagihan, kelebihannya adalah belanja non-cicilan. */
export function porsiCicilan(b: Bucket, items: Item[], bayar: Bayar[], bulan: string, amount: number): number {
  if (b.statementMonth !== bulan || !b.statementTotal) return amount
  return Math.min(amount, rencanaBulan(items, bayar, bulan).payable)
}

export type Status = ReturnType<typeof statusBucket>

/** Keadaan satu bucket pada bulan aktifnya. `items` dan `bayar` hanya milik bucket itu. */
export function statusBucket(b: Bucket, items: Item[], bayar: Bayar[], bulanIni: string) {
  const bulan = activeMonth(b, bulanIni)
  const r = rencanaBulan(items, bayar, bulan)
  const lembar = b.statementMonth === bulan && !!b.statementTotal
  const paid = jumlahkan(bayar.filter((p) => p.month === bulan).map((p) => p.amount))
  const bill = lembar ? b.statementTotal! : r.carry + r.due
  const remaining = lembar ? Math.max(0, bill - paid) : r.payable
  const pct = b.minPct / 100
  const hitung =
    lembar && b.minPayment !== null
      ? b.minPayment
      : b.minWithInstallments
        ? r.due + pct * Math.max(0, bill - r.due)
        : Math.max(pct * bill, b.minFloor)
  return { bulan, lembar, bill, paid, remaining, minimum: Math.min(bill, Math.round(hitung)), due: r.due }
}

/** Perkiraan bulan berikutnya, bisa disimulasikan dengan tambahan bayar. */
export function perkiraan(b: Bucket, items: Item[], s: Status, tambahan = 0) {
  const paid = s.paid + tambahan
  const sisa = Math.max(0, s.remaining - tambahan)
  const bulan = geserBulan(s.bulan, 1)
  const cicilan = dueIn(items, bulan)
  const belowMin = paid > 0 && s.minimum > 0 && paid < s.minimum
  let bunga = 0
  let denda = 0
  if (paid > 0) {
    bunga = Math.round((sisa * b.interestPct) / 100)
    if (belowMin && b.lateFeePct > 0) {
      denda = Math.max(b.lateFeeMin, Math.round((s.bill * b.lateFeePct) / 100))
      if (b.lateFeeMax > 0) denda = Math.min(denda, b.lateFeeMax)
    }
  }
  return { bulan, paid, sisa, bunga, denda, cicilan, belowMin, total: paid > 0 ? sisa + bunga + denda + cicilan : cicilan }
}

/** Total semua bucket untuk `banyak` bulan, mulai dari bulan aktif paling awal. */
export function totalPerBulan(buckets: Bucket[], items: Item[], bayar: Bayar[], bulanIni: string, banyak = 3) {
  const data = buckets.map((b) => {
    const milik = items.filter((i) => i.groupId === b.id)
    const s = statusBucket(b, milik, bayar.filter((p) => p.groupId === b.id), bulanIni)
    return { milik, s, depan: perkiraan(b, milik, s) }
  })
  const awal = data.map((d) => d.s.bulan).sort()[0] ?? bulanIni
  return Array.from({ length: banyak }, (_, i) => {
    const bulan = geserBulan(awal, i)
    const total = jumlahkan(
      data.map((d) => {
        if (bulan < d.s.bulan) return 0
        if (bulan === d.s.bulan) return d.s.remaining
        return bulan === d.depan.bulan ? d.depan.total : dueIn(d.milik, bulan)
      }),
    )
    return { bulan, total }
  })
}

export type Rutin = { nama: string; jumlah: number; tanggal: string; sudah: boolean }

/**
 * Pengeluaran rutin = transaksi bercentang Kewajiban, dikelompokkan per keterangan, yang muncul bulan ini
 * atau bulan lalu. Nilainya total bulan terakhir ia muncul. Yang berasal dari menu Cicilan tidak ikut,
 * supaya tidak terhitung dua kali.
 */
export function rutinDari(transaksi: Transaksi[], bulanIni: string): Rutin[] {
  const lalu = geserBulan(bulanIni, -1)
  const peta = new Map<string, Rutin>()
  const terbaruDulu = transaksi
    .filter((t) => t.jenis === 'keluar' && t.kewajiban && !t.dariCicilan)
    .filter((t) => t.tanggal.slice(0, 7) === bulanIni || t.tanggal.slice(0, 7) === lalu)
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
  for (const t of terbaruDulu) {
    const kunci = t.keterangan.trim().toLowerCase()
    const ada = peta.get(kunci)
    if (!ada) peta.set(kunci, { nama: t.keterangan, jumlah: t.jumlah, tanggal: t.tanggal, sudah: t.tanggal.startsWith(bulanIni) })
    else if (t.tanggal.slice(0, 7) === ada.tanggal.slice(0, 7)) ada.jumlah += t.jumlah
  }
  return [...peta.values()].sort((a, b) => b.jumlah - a.jumlah)
}
