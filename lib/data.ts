import type { Bayar, Bucket, Item, Jenis } from './cicilan'
import { balik, type Gantian } from './gantian'
import type { Peran } from './sesi'
// Pembacaan data (server only). Bukan Server Action, jadi tidak jadi endpoint.
import { FOTO_BUCKET, FOTO_URL_TTL } from './constants'
import { geserBulan, hhmm } from './format'
import { semuaBaris } from './semua-baris'
import { admin } from './supabase-admin'
import type { Dompet, FotoItem, Kegiatan, Status, Tempat, TempatRingkas, Transaksi, Ulasan } from './types'

type FotoRow = { id: string; storage_path: string; created_at: string; mime_type?: string; nama_file?: string | null }

/** Satu panggilan batch untuk semua signed URL (berlaku 1 jam), hanya untuk foto yang tampil. */
async function signedUrls(rows: FotoRow[]): Promise<Map<string, string>> {
  const urls = new Map<string, string>()
  if (rows.length === 0) return urls
  for (let i = 0; i < rows.length; i += 500) {
    const { data, error } = await admin()
      .storage.from(FOTO_BUCKET)
      .createSignedUrls(
        rows.slice(i, i + 500).map((r) => r.storage_path),
        FOTO_URL_TTL,
      )
    if (error) throw new Error(error.message)
    for (const d of data ?? []) if (d.path && d.signedUrl) urls.set(d.path, d.signedUrl)
  }
  return urls
}

function toItems(rows: FotoRow[] | null, urls: Map<string, string>): FotoItem[] {
  return [...(rows ?? [])]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .flatMap((r) => {
      const url = urls.get(r.storage_path)
      return url ? [{ id: r.id, url, pdf: r.mime_type === 'application/pdf', nama: r.nama_file ?? null }] : []
    })
}

/** Jumlah kunjungan per tempat = jumlah kegiatan terlaksana yang terhubung ke tempat itu. */
async function kunjunganPerTempat(): Promise<Map<string, number>> {
  const counts = new Map<string, number>()
  const res = await semuaBaris((a, b) =>
    admin().from('kegiatan').select('tempat_id').eq('status', 'terlaksana').not('tempat_id', 'is', null).order('id').range(a, b),
  )
  if (res.error) return counts // kolom tempat_id belum ada (migrasi 0003 belum dijalankan)
  for (const r of res.data ?? []) {
    const id = r.tempat_id as string
    counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return counts
}

/** Bulan (YYYY-MM) yang ada isinya di Histori, terbaru di depan. */
export async function bulanHistori(): Promise<string[]> {
  const res = await semuaBaris((a, b) =>
    admin()
      .from('kegiatan')
      .select('tanggal')
      .in('status', ['terlaksana', 'batal'])
      .order('tanggal', { ascending: false })
      .order('id')
      .range(a, b),
  )
  if (res.error) throw new Error(res.error.message)
  return [...new Set((res.data ?? []).map((r) => (r.tanggal as string).slice(0, 7)))]
}

/** 'terlaksana' = isi Histori, termasuk yang batal. `bulan` (YYYY-MM) = hanya bulan itu. */
export async function listKegiatan(status: 'rencana' | 'terlaksana', bulan?: string): Promise<Kegiatan[]> {
  const batas = bulan ? [`${bulan}-01`, `${geserBulan(bulan, 1)}-01`] : ['0001-01-01', '9999-12-31']
  // Foto ikut dalam satu query (relasi foto.kegiatan_id), jadi tidak ada query kedua.
  const res = await semuaBaris((a, b) =>
    admin()
      .from('kegiatan')
      .select('*, foto(*)')
      .in('status', status === 'rencana' ? ['rencana'] : ['terlaksana', 'batal'])
      .gte('tanggal', batas[0])
      .lt('tanggal', batas[1])
      .order('tanggal', { ascending: true })
      .order('jam', { ascending: true })
      .order('id')
      .range(a, b),
  )
  if (res.error) throw new Error(res.error.message)

  const rows = res.data ?? []
  const urls = await signedUrls(rows.flatMap((r) => (r.foto ?? []) as FotoRow[]))
  return rows.map((r) => ({
    id: r.id,
    tanggal: r.tanggal,
    jam: hhmm(r.jam) ?? '00:00',
    kegiatan: r.kegiatan,
    lokasi: r.lokasi,
    budget: r.budget,
    status: r.status as Status,
    tempatId: (r.tempat_id as string | null | undefined) ?? null,
    catatan: (r.catatan as string | null | undefined) ?? null,
    nilai: (r.nilai as Kegiatan['nilai'] | undefined) ?? null,
    fotos: toItems(r.foto as FotoRow[], urls),
  }))
}

/** Jam kegiatan pada tanggal ini yang sudah diceklis, untuk menentukan rencana yang terlewat. */
export async function jamSelesai(tanggal: string): Promise<string[]> {
  const res = await admin().from('kegiatan').select('jam').eq('status', 'terlaksana').eq('tanggal', tanggal)
  if (res.error) throw new Error(res.error.message)
  return (res.data ?? []).map((r) => hhmm(r.jam) ?? '00:00')
}

/** Bintang dan catatan tiap kunjungan, dikelompokkan per tempat. */
async function ulasanPerTempat(): Promise<Map<string, Ulasan[]>> {
  const hasil = new Map<string, Ulasan[]>()
  const res = await semuaBaris((a, b) =>
    admin()
      .from('kegiatan')
      .select('*')
      .eq('status', 'terlaksana')
      .not('tempat_id', 'is', null)
      .order('tanggal', { ascending: false })
      .order('id')
      .range(a, b),
  )
  if (res.error) return hasil
  for (const r of res.data ?? []) {
    if (!r.nilai && !r.catatan) continue
    const id = r.tempat_id as string
    const baris = { id: r.id, tanggal: r.tanggal, nilai: r.nilai ?? {}, catatan: r.catatan ?? null }
    hasil.set(id, [...(hasil.get(id) ?? []), baris])
  }
  return hasil
}

export async function listTempat(): Promise<Tempat[]> {
  const [res, kunjungan, ulasan] = await Promise.all([
    semuaBaris((a, b) => admin().from('tempat').select('*, foto(*)').order('nama', { ascending: true }).order('id').range(a, b)),
    kunjunganPerTempat(),
    ulasanPerTempat(),
  ])
  if (res.error) throw new Error(res.error.message)

  const rows = res.data ?? []
  const urls = await signedUrls(rows.flatMap((r) => (r.foto ?? []) as FotoRow[]))
  return rows.map((r) => ({
    id: r.id,
    nama: r.nama,
    kategori: r.kategori,
    kota: r.kota,
    buka: hhmm(r.buka),
    tutup: hhmm(r.tutup),
    linkMaps: r.link_maps,
    lat: r.lat,
    lng: r.lng,
    kunjungan: kunjungan.get(r.id) ?? 0,
    createdAt: r.created_at as string,
    ulasan: ulasan.get(r.id) ?? [],
    fotos: toItems(r.foto as FotoRow[], urls),
  }))
}

/** Daftar tempat tanpa foto: ringan, untuk rekomendasi di form rencana dan tautan Maps di kartu. */
export async function listTempatRingkas(): Promise<TempatRingkas[]> {
  const [res, kunjungan] = await Promise.all([
    semuaBaris((a, b) => admin().from('tempat').select('*').order('nama', { ascending: true }).order('id').range(a, b)),
    kunjunganPerTempat(),
  ])
  if (res.error) throw new Error(res.error.message)
  return (res.data ?? []).map((r) => ({
    id: r.id,
    nama: r.nama,
    kategori: r.kategori,
    kota: r.kota,
    linkMaps: r.link_maps,
    lat: r.lat,
    lng: r.lng,
    kunjungan: kunjungan.get(r.id) ?? 0,
  }))
}

/** Semua transaksi, terbaru di atas. Datanya kecil, jadi saldo dan periode dihitung di klien. */
export async function listTransaksi(): Promise<Transaksi[]> {
  const res = await semuaBaris((a, b) =>
    admin()
      .from('transaksi')
      .select('*')
      .order('tanggal', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id')
      .range(a, b),
  )
  if (res.error) throw new Error(res.error.message)
  return (res.data ?? []).map((r) => ({
    id: r.id,
    tanggal: r.tanggal,
    jenis: r.jenis as Transaksi['jenis'],
    jumlah: Number(r.jumlah),
    keterangan: r.keterangan,
    dompetId: r.dompet_id as string,
    tujuanId: (r.dompet_tujuan_id as string | null) ?? null,
    liburanSelesai: (r.liburan_selesai as string | null | undefined) ?? null,
    kewajiban: r.kewajiban === true,
    dariGantian: Boolean(r.gantian_id),
    dariCicilan: Boolean(r.cicilan_bayar_id),
  }))
}

export async function listDompet(): Promise<Dompet[]> {
  const res = await admin()
    .from('dompet')
    .select('*')
    .order('urut', { ascending: true })
    .order('created_at', { ascending: true })
  if (res.error) throw new Error(res.error.message)
  return (res.data ?? []).map((r) => ({
    id: r.id as string,
    nama: r.nama as string,
    urut: r.urut as number,
    jatah: r.jatah === null || r.jatah === undefined ? null : Number(r.jatah),
    jenis: (['bulanan', 'tabungan', 'liburan'].includes(r.jenis) ? r.jenis : null) as Dompet['jenis'],
    hari: r.hari === null || r.hari === undefined ? null : Number(r.hari),
  }))
}

/**
 * Dompet transaksi tiap catatan gantian (id gantian -> id dompet).
 * null = migrasi 0012 belum dijalankan.
 */
export async function dompetGantian(): Promise<Record<string, string> | null> {
  const res = await semuaBaris((a, b) =>
    admin().from('transaksi').select('gantian_id, dompet_id').not('gantian_id', 'is', null).order('id').range(a, b),
  )
  if (res.error) {
    if (/gantian_id/.test(res.error.message)) return null
    throw new Error(res.error.message)
  }
  return Object.fromEntries((res.data ?? []).map((r) => [r.gantian_id as string, r.dompet_id as string]))
}

/**
 * Semua catatan gantian (terbaru di atas) dan nama lawannya. `siap: false` = migrasi 0009 belum dijalankan.
 */
export async function listGantian(peran: Peran = 'pemilik'): Promise<{
  siap: boolean
  nama: string
  items: Gantian[]
  /** Nama pemilik di mata tamu dan dompet tempat catatan tamu dicatat (migrasi 0016). */
  namaPemilik: string
  dompetTamu: string | null
}> {
  const kosong = { siap: false, nama: 'Adik', items: [], namaPemilik: 'Kakak', dompetTamu: null }
  const setting = await admin().from('gantian_setting').select('*').limit(1)
  if (setting.error) {
    if (/gantian/.test(setting.error.message)) return kosong
    throw new Error(setting.error.message)
  }
  const s = setting.data?.[0]
  const namaPemilik = (s?.nama_pemilik as string | undefined) ?? 'Kakak'
  const dompetTamu = (s?.dompet_tamu as string | null | undefined) ?? null
  const res = await semuaBaris((a, b) =>
    admin()
      .from('gantian')
      .select('*')
      .order('tanggal', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id')
      .range(a, b),
  )
  if (res.error) throw new Error(res.error.message)
  const items: Gantian[] = (res.data ?? []).map((r) => ({
    id: r.id as string,
    tanggal: r.tanggal as string,
    jenis: r.jenis as Gantian['jenis'],
    pelaku: r.pelaku as Gantian['pelaku'],
    jumlah: Number(r.jumlah),
    bagi: Boolean(r.bagi),
    keterangan: r.keterangan as string,
    rincian: Array.isArray(r.rincian) ? (r.rincian as Gantian['rincian']) : null,
    oleh: r.dibuat_oleh === 'tamu' ? ('tamu' as const) : ('pemilik' as const),
  }))
  const nama = (s?.nama as string | undefined) ?? 'Adik'
  if (peran === 'tamu') return { siap: true, nama: namaPemilik, items: items.map(balik), namaPemilik, dompetTamu }
  return { siap: true, nama, items, namaPemilik, dompetTamu }
}

/** Semua data menu Cicilan. `siap: false` = migrasi 0015 belum dijalankan. */
export async function listCicilan(): Promise<{ siap: boolean; buckets: Bucket[]; items: Item[]; bayar: Bayar[] }> {
  const ambil = (tabel: string, urut: string) =>
    semuaBaris((a, b) => admin().from(tabel).select('*').order(urut).order('id').range(a, b))
  const [g, i, p] = await Promise.all([
    ambil('installment_groups', 'created_at'),
    ambil('installments', 'created_at'),
    ambil('installment_payments', 'paid_on'),
  ])
  const gagal = g.error ?? i.error ?? p.error
  if (gagal) {
    if (/installment/.test(gagal.message)) return { siap: false, buckets: [], items: [], bayar: [] }
    throw new Error(gagal.message)
  }
  return {
    siap: true,
    buckets: (g.data ?? []).map((r) => ({
      id: r.id as string,
      name: r.name as string,
      kind: r.kind as Jenis,
      dueDay: Number(r.due_day),
      interestPct: Number(r.interest_pct),
      minPct: Number(r.min_pct),
      minFloor: Number(r.min_floor),
      minWithInstallments: Boolean(r.min_with_installments),
      lateFeePct: Number(r.late_fee_pct),
      lateFeeMin: Number(r.late_fee_min),
      lateFeeMax: Number(r.late_fee_max),
      statementMonth: (r.statement_month as string | null) ?? null,
      statementTotal: r.statement_total === null ? null : Number(r.statement_total),
      minPayment: r.min_payment === null ? null : Number(r.min_payment),
      payNote: (r.pay_note as string | null) ?? null,
    })),
    items: (i.data ?? []).map((r) => ({
      id: r.id as string,
      groupId: r.group_id as string,
      name: r.name as string,
      principal: Number(r.principal),
      ratePct: Number(r.rate_pct),
      tenor: Number(r.tenor),
      monthlyAmount: Number(r.monthly_amount),
      startMonth: r.start_month as string,
      trackFrom: (r.track_from as string | null) ?? null,
      note: (r.note as string | null) ?? null,
    })),
    bayar: (p.data ?? []).map((r) => ({
      id: r.id as string,
      groupId: r.group_id as string,
      month: r.month as string,
      amount: Number(r.amount),
      porsiCicilan: Number(r.porsi_cicilan),
      paidOn: r.paid_on as string,
    })),
  }
}
