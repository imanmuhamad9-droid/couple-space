'use client'

import { useId, useState } from 'react'
import { formatTanggalSingkat, rupiah } from '@/lib/format'
import type { Transaksi } from '@/lib/types'
import { addDays, selisihHari, totalBulanan, totalHarian } from '@/lib/uang'
import { PickerField } from './ui'

const LEBAR = 320
const TINGGI = 190
const TEPI = 12 // ruang untuk titik di pinggir
const ATAS = 34 // ruang untuk balon nominal
const DASAR = TINGGI - 20 // garis nol; di bawahnya label sumbu datar
const KANAN = LEBAR - 46 // di kanannya label nominal

const RENTANG = [
  ['minggu', 'Mingguan', 'Total 7 hari terakhir'],
  ['bulan', 'Bulanan', 'Total 30 hari terakhir'],
  ['tahun', 'Tahunan', 'Total 12 bulan terakhir'],
  ['kustom', 'Kustom', 'Total rentang dipilih'],
] as const
type Rentang = (typeof RENTANG)[number][0]

const format = (iso: string, opsi: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('id-ID', { ...opsi, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))
const ringkas = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 })

/** Batas atas sumbu: angka bulat terdekat di atas nilai terbesar. */
function bulatkan(n: number): number {
  const pangkat = 10 ** Math.floor(Math.log10(n))
  return [1, 2, 4, 6, 8, 10].find((k) => k * pangkat >= n)! * pangkat
}

/**
 * Grafik area total per hari/bulan (satu seri), lalu daftar nominalnya. Tekan satu titik untuk
 * melihat nominalnya; bawaan menyorot yang terbesar.
 */
export function GrafikMinggu({
  items,
  jenis,
  dompetId,
  today,
}: {
  items: Transaksi[]
  jenis: 'masuk' | 'keluar'
  dompetId: string | null
  today: string
}) {
  const [rentang, setRentang] = useState<Rentang>('minggu')
  const [dari, setDari] = useState(addDays(today, -13))
  const [sampai, setSampai] = useState(today)
  const [pilih, setPilih] = useState<number | null>(null)
  const gradien = useId()

  // Kustom: batas tahun supaya tahun yang baru setengah diketik tidak membuat ribuan titik.
  const sah = dari >= '2000-01-01' && sampai >= dari && sampai <= '2100-12-31'
  const hari = sah ? selisihHari(dari, sampai) + 1 : 0
  const bulanan = rentang === 'tahun' || (rentang === 'kustom' && hari > 62)

  function ambil() {
    if (rentang === 'minggu') return totalHarian(items, jenis, dompetId, today, 7)
    if (rentang === 'bulan') return totalHarian(items, jenis, dompetId, today, 30)
    if (rentang === 'tahun') {
      // Bulan ini dan 11 bulan sebelumnya.
      const awal = `${Number(today.slice(0, 4)) - 1}${today.slice(4, 7)}-28`
      return totalBulanan(items, jenis, dompetId, `${addDays(awal, 7).slice(0, 7)}-01`, today)
    }
    if (!sah) return []
    return bulanan ? totalBulanan(items, jenis, dompetId, dari, sampai) : totalHarian(items, jenis, dompetId, sampai, hari)
  }
  const data = ambil()

  const total = data.reduce((s, d) => s + d.jumlah, 0)
  const terbesar = Math.max(0, ...data.map((d) => d.jumlah))
  const atap = terbesar > 0 ? bulatkan(terbesar) : 1
  const sorot = pilih ?? (terbesar > 0 ? data.findIndex((d) => d.jumlah === terbesar) : null)

  const kolom = data.length > 1 ? (KANAN - 2 * TEPI) / (data.length - 1) : 0
  const x = (i: number) => (data.length > 1 ? TEPI + i * kolom : KANAN / 2)
  // Skala akar, bukan lurus: ratusan ribu di samping jutaan tetap terlihat naik.
  // Label sumbu mengikuti skala yang sama, jadi jarak garisnya rata tetapi angkanya tidak.
  const y = (n: number) => DASAR - Math.sqrt(n / atap) * (DASAR - ATAS)
  // Lengkung dengan garis singgung datar di tiap titik, sehingga tidak pernah turun di bawah nol.
  const garis = data
    .map((d, i) => {
      if (i === 0) return `M${x(0)},${y(d.jumlah)}`
      const tengah = x(i) - kolom / 2
      return `C${tengah},${y(data[i - 1].jumlah)} ${tengah},${y(d.jumlah)} ${x(i)},${y(d.jumlah)}`
    })
    .join('')

  const judul = (iso: string) =>
    bulanan ? format(iso, { month: 'long', year: 'numeric' }) : format(iso, { weekday: 'short', day: 'numeric', month: 'short' })
  const sumbu = (iso: string) =>
    bulanan ? format(iso, { month: 'short' }) : rentang === 'minggu' ? format(iso, { weekday: 'short' }) : formatTanggalSingkat(iso)
  // Label sumbu datar dijarangkan bila titiknya banyak; titik terakhir selalu berlabel.
  const lompat = Math.ceil(data.length / (bulanan || rentang === 'minggu' ? 12 : 5))

  function ganti(ubah: () => void) {
    ubah()
    setPilih(null)
  }

  return (
    <div>
      <p className="text-sm text-muted">{RENTANG.find(([id]) => id === rentang)![2]}</p>
      <p className="text-2xl font-bold tabular-nums">{rupiah(total)}</p>

      <div className="mt-3 grid grid-cols-4 gap-1 rounded-xl bg-gray-100 p-1">
        {RENTANG.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={rentang === id}
            onClick={() => ganti(() => setRentang(id))}
            className={`h-9 rounded-lg text-sm font-medium ${rentang === id ? 'bg-white text-ink shadow-sm' : 'text-muted'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {rentang === 'kustom' && (
        <div className="mt-3 grid grid-cols-2 gap-3">
          <PickerField label="Dari" type="date" value={dari} onChange={(v) => ganti(() => setDari(v))} />
          <PickerField label="Sampai" type="date" value={sampai} onChange={(v) => ganti(() => setSampai(v))} />
        </div>
      )}

      {data.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">Pilih tanggal &quot;Sampai&quot; yang sama atau setelah &quot;Dari&quot;.</p>
      ) : (
        <>
          <div className="relative mt-3">
            <svg viewBox={`0 0 ${LEBAR} ${TINGGI}`} className={`w-full ${jenis === 'masuk' ? 'text-done' : 'text-del'}`} aria-hidden="true">
              <defs>
                <linearGradient id={gradien} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="currentColor" stopOpacity={0.35} />
                  <stop offset="1" stopColor="currentColor" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              {[0, 1, 2, 3, 4].map((k) => {
                const nilai = atap * (k / 4) ** 2
                return (
                  <g key={k}>
                    <line x1={0} x2={KANAN} y1={y(nilai)} y2={y(nilai)} className="stroke-line" strokeDasharray="3 3" />
                    {(terbesar > 0 || k === 0) && (
                      <text x={LEBAR} y={y(nilai) + 3} textAnchor="end" className="fill-muted text-[10px]">
                        Rp {ringkas.format(nilai)}
                      </text>
                    )}
                  </g>
                )
              })}
              <path d={`${garis}L${x(data.length - 1)},${DASAR}L${x(0)},${DASAR}Z`} fill={`url(#${gradien})`} />
              <path d={garis} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
              {sorot !== null && <line x1={x(sorot)} x2={x(sorot)} y1={ATAS - 10} y2={DASAR} className="stroke-muted" strokeDasharray="2 3" />}
              {data.map((d, i) => (
                <g key={d.tanggal}>
                  {(data.length <= 12 || i === sorot) && (
                    <circle cx={x(i)} cy={y(d.jumlah)} r={i === sorot ? 5 : 3.5} fill="currentColor" stroke="white" strokeWidth={2} />
                  )}
                  {(data.length - 1 - i) % lompat === 0 && (
                    <text x={x(i)} y={TINGGI - 5} textAnchor="middle" className="fill-muted text-[10px]">
                      {sumbu(d.tanggal)}
                    </text>
                  )}
                  <rect
                    x={x(i) - (kolom || KANAN) / 2}
                    y={0}
                    width={kolom || KANAN}
                    height={TINGGI}
                    fill="transparent"
                    className="cursor-pointer"
                    onClick={() => setPilih(i)}
                  />
                </g>
              ))}
            </svg>
            {sorot !== null && data[sorot] && (
              // Digeser sebanding posisinya, supaya balon tidak keluar dari tepi grafik.
              <p
                className="pointer-events-none absolute top-0 whitespace-nowrap rounded-lg border border-line bg-white px-2 py-1 text-xs shadow-sm"
                style={{ left: `${(x(sorot) / LEBAR) * 100}%`, translate: `-${(x(sorot) / KANAN) * 100}% 0` }}
              >
                {judul(data[sorot].tanggal)} • <b className="tabular-nums">{rupiah(data[sorot].jumlah)}</b>
              </p>
            )}
          </div>

          <dl className="mt-2 divide-y divide-line text-sm">
            {data
              .map((d, i) => (
                <div key={d.tanggal} className={`flex justify-between gap-3 py-1.5 ${i === sorot ? 'font-semibold' : ''}`}>
                  <dt className="text-muted">{judul(d.tanggal)}</dt>
                  <dd className="tabular-nums">{rupiah(d.jumlah)}</dd>
                </div>
              ))
              .reverse()}
          </dl>
        </>
      )}
    </div>
  )
}
