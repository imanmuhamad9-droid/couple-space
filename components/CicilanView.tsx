'use client'

import { ArrowLeft, Pencil, Trash2, Wallet } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { deleteBayar, deleteBucket, deleteItem } from '@/app/actions/cicilan'
import {
  dueIn,
  installmentNo,
  JENIS,
  jatuhTempo,
  perkiraan,
  statusBucket,
  totalPerBulan,
  type Bayar,
  type Bucket,
  type Item,
  type Rutin,
  type Status,
} from '@/lib/cicilan'
import { formatBulan, formatBulanRingkas, formatTanggalHariRingkas, formatTanggalRingkas, geserBulan, rupiah } from '@/lib/format'
import type { Dompet } from '@/lib/types'
import { selisihHari } from '@/lib/uang'
import { BayarForm, BucketForm, ItemForm } from './CicilanForm'
import { useFeedback } from './Feedback'
import { ConfirmSheet, Sheet } from './Sheet'
import { TagihanList } from './TagihanList'
import { Empty, Fab, PageHeader } from './ui'

const TAB = ['Pembayaran', 'Cicilan', 'Jadwal'] as const
type Hapus = { judul: string; pesan: string; jalankan: () => void }
type Milik = { i: Item[]; p: Bayar[]; s: Status; depan: ReturnType<typeof perkiraan> }

const tombolKembali = 'grid size-11 place-items-center rounded-full bg-gray-200 text-muted'
// Pola yang sama dengan riwayat di Uang dan Gantian: satu kartu putih, baris dipisah garis.
const daftarKartu = 'divide-y divide-line overflow-hidden rounded-2xl bg-white shadow-sm'
const baris = 'flex w-full items-center justify-between gap-3 px-3 py-3 text-left active:bg-gray-50'
const judulBagian = 'mb-1.5 px-3 text-xs font-semibold text-muted'
const gradasi = 'rounded-2xl bg-gradient-to-br p-4 text-white shadow-md'

function statusTempo(b: Bucket, s: Status, today: string): { label: string; warna: string } {
  if (!s.bill) return { label: 'Kosong', warna: 'text-muted' }
  if (!s.remaining) return { label: 'Lunas bulan ini', warna: 'text-done' }
  const hari = selisihHari(today, jatuhTempo(s.bulan, b.dueDay))
  if (hari < 0) return { label: `Telat ${-hari} hari`, warna: 'text-del' }
  return { label: hari === 0 ? 'Jatuh tempo hari ini' : `${hari} hari lagi`, warna: 'text-edit' }
}

function Rincian({ data }: { data: [string, ReactNode][] }) {
  return (
    <dl className="divide-y divide-line text-sm">
      {data.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3 py-1.5">
          <dt className="shrink-0 text-muted">{k}</dt>
          <dd className="min-w-0 break-words text-right tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

export function CicilanView({
  siap,
  buckets,
  items,
  bayar,
  dompet,
  rutin,
  today,
}: {
  siap: boolean
  buckets: Bucket[]
  items: Item[]
  bayar: Bayar[]
  dompet: Dompet[]
  /** Dari transaksi bercentang Kewajiban. */
  rutin: Rutin[]
  today: string
}) {
  const { track } = useFeedback()
  // Detail memakai ?id= di riwayat browser, supaya tombol Back HP menutupnya.
  const id = useSearchParams().get('id')
  const [tab, setTab] = useState<(typeof TAB)[number]>('Pembayaran')
  const [menu, setMenu] = useState<'Cicilan' | 'Tagihan'>('Cicilan')
  const [formBucket, setFormBucket] = useState<{ edit: Bucket | null } | null>(null)
  const [formItem, setFormItem] = useState<{ edit: Item | null } | null>(null)
  const [pilihItem, setPilihItem] = useState<Item | null>(null)
  const [pilihBayar, setPilihBayar] = useState<Bayar | null>(null)
  const [membayar, setMembayar] = useState(false)
  const [hapus, setHapus] = useState<Hapus | null>(null)
  const bulanIni = today.slice(0, 7)

  const milik = (b: Bucket): Milik => {
    const i = items.filter((x) => x.groupId === b.id)
    const p = bayar.filter((x) => x.groupId === b.id)
    const s = statusBucket(b, i, p, bulanIni)
    return { i, p, s, depan: perkiraan(b, i, s) }
  }
  const aktif = buckets.find((b) => b.id === id) ?? null
  const d = aktif ? milik(aktif) : null
  const total = totalPerBulan(buckets, items, bayar, bulanIni)

  const kembali = aktif ? (
    <button type="button" onClick={() => window.history.back()} aria-label="Kembali ke daftar" className={tombolKembali}>
      <ArrowLeft size={18} />
    </button>
  ) : (
    <Link href="/uang" aria-label="Kembali ke Uang" className={tombolKembali}>
      <ArrowLeft size={18} />
    </Link>
  )

  if (!siap) {
    return (
      <>
        <PageHeader title="Cicilan" info="cicilan" right={kembali} />
        <Empty>Database belum siap. Jalankan supabase/migrations/0015_cicilan.sql di Supabase SQL Editor.</Empty>
      </>
    )
  }

  function buka(b: Bucket) {
    setTab('Pembayaran')
    window.history.pushState(null, '', `?id=${b.id}`)
    window.scrollTo(0, 0)
  }

  function daftar() {
    return (
      <>
        <section className={`mx-4 from-blue-700 to-violet-500 ${gradasi}`}>
          <p className="text-sm opacity-85">Belum dibayar · {formatBulan(total[0].bulan)}</p>
          <p className="mt-0.5 text-3xl font-bold tabular-nums">{rupiah(total[0].total)}</p>
        </section>

        <div className="mx-4 mt-3 grid grid-cols-2 gap-2">
          {total.slice(1).map((t) => (
            <div key={t.bulan} className="min-w-0 rounded-xl bg-white p-3 shadow-sm">
              <p className="text-xs text-muted">{formatBulan(t.bulan)}</p>
              <p className="mt-0.5 truncate text-base font-bold tabular-nums">{rupiah(t.total)}</p>
            </div>
          ))}
        </div>

        <div className="mx-4 mt-4">
          {buckets.length === 0 ? (
            <Empty>Tekan + untuk menambah kartu kredit, paylater, atau pinjaman.</Empty>
          ) : (
            <>
              <h2 className={judulBagian}>Kartu dan pinjaman</h2>
              <div className={daftarKartu}>
                {buckets.map((b) => {
                  const x = milik(b)
                  const st = statusTempo(b, x.s, today)
                  return (
                    <button key={b.id} type="button" onClick={() => buka(b)} className={baris}>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-base font-medium">{b.name}</span>
                        <span className="block truncate text-xs text-muted">
                          {JENIS[b.kind]} · tgl {b.dueDay} · <span className={`font-semibold ${st.warna}`}>{st.label}</span>
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-semibold tabular-nums">{rupiah(x.s.remaining)}</span>
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </div>
        <Fab label="Tambah kartu atau pinjaman" onClick={() => setFormBucket({ edit: null })} />
      </>
    )
  }

  function pembayaran(b: Bucket, x: Milik) {
    const { s, depan } = x
    // Terbaru di atas.
    const riwayat = [...x.p].reverse()
    return (
      <>
        <section>
          <h2 className={judulBagian}>Tagihan {formatBulan(s.bulan)}</h2>
          <div className="rounded-2xl bg-white px-3 py-1 shadow-sm">
            <Rincian
              data={[
                ['Total tagihan', rupiah(s.bill)],
                ['Sudah dibayar', rupiah(s.paid)],
                ['Pembayaran minimum', `${rupiah(s.minimum)}${s.bill && (!s.remaining || s.paid >= s.minimum) ? ' (terpenuhi)' : ''}`],
                ...(b.payNote ? ([['Bayar ke', b.payNote]] as [string, ReactNode][]) : []),
              ]}
            />
          </div>
        </section>

        <section>
          <h2 className={judulBagian}>Perkiraan {formatBulan(depan.bulan)}</h2>
          <div className="rounded-2xl bg-white px-3 py-1 shadow-sm">
            <Rincian
              data={[
                ...(depan.paid
                  ? ([
                      ['Sisa belum dibayar', rupiah(depan.sisa)],
                      ['Bunga (perkiraan)', rupiah(depan.bunga)],
                      ['Denda keterlambatan', rupiah(depan.denda)],
                    ] as [string, ReactNode][])
                  : []),
                ['Cicilan baru', rupiah(depan.cicilan)],
                ['Total', <b key="t">{rupiah(depan.total)}</b>],
              ]}
            />
          </div>
          {!depan.paid && s.remaining > 0 && (
            <p className="mt-1.5 px-3 text-xs text-muted">Belum ada pembayaran bulan ini, jadi angkanya murni cicilan baru.</p>
          )}
          {depan.belowMin && (
            <p className="mt-1.5 px-3 text-xs font-semibold text-del">Pembayaran masih di bawah minimum: kena denda dan kolektibilitas bisa turun.</p>
          )}
        </section>

        {riwayat.length > 0 && (
          <section>
            <h2 className={judulBagian}>Riwayat bayar</h2>
            <div className={daftarKartu}>
              {riwayat.map((p) => (
                <button key={p.id} type="button" onClick={() => setPilihBayar(p)} className={baris}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-medium">{formatTanggalHariRingkas(p.paidOn)}</span>
                    <span className="block text-xs text-muted">Tagihan {formatBulan(p.month)}</span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-done">{rupiah(p.amount)}</span>
                </button>
              ))}
            </div>
          </section>
        )}
      </>
    )
  }

  function keterangan(i: Item, bulan: string) {
    const ke = installmentNo(i, bulan)
    if (ke) return `Cicilan ke ${ke} dari ${i.tenor}`
    return i.startMonth > bulan ? `Mulai ${formatBulanRingkas(i.startMonth)}` : 'Selesai'
  }

  function cicilan(x: Milik) {
    if (x.i.length === 0) return <Empty>Tekan + untuk menambah cicilan.</Empty>
    return (
      <div className={daftarKartu}>
        {x.i.map((i) => (
          <button key={i.id} type="button" onClick={() => setPilihItem(i)} className={baris}>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-base font-medium">{i.name}</span>
              <span className="block truncate text-xs text-muted">{keterangan(i, x.s.bulan)}</span>
            </span>
            <span className="shrink-0 text-sm font-semibold tabular-nums">{rupiah(i.monthlyAmount)}</span>
          </button>
        ))}
      </div>
    )
  }

  function jadwal(x: Milik) {
    const bulan = Array.from({ length: 13 }, (_, n) => {
      const b = geserBulan(x.s.bulan, n)
      return { b, total: n === 0 ? x.s.remaining : dueIn(x.i, b) }
    }).filter((r, n) => n === 0 || r.total > 0)
    const selesai = x.i.map((i) => geserBulan(i.startMonth, i.tenor - 1)).sort().at(-1)
    return (
      <section>
        <div className="rounded-2xl bg-white px-3 py-1 shadow-sm">
          <Rincian data={bulan.map((r, n) => [`${formatBulan(r.b)}${n === 0 ? ' (sisa)' : ''}`, rupiah(r.total)])} />
        </div>
        <p className="mt-1.5 px-3 text-xs text-muted">
          Bulan setelahnya hanya cicilan yang jatuh di bulan itu, belum termasuk sisa, bunga, atau belanja lain.
          {selesai && ` Cicilan terakhir selesai ${formatBulan(selesai)}.`}
        </p>
      </section>
    )
  }

  function detail(b: Bucket, x: Milik) {
    const st = statusTempo(b, x.s, today)
    const persen = x.s.bill ? Math.min(100, (1 - x.s.remaining / x.s.bill) * 100) : 0
    const warna = st.warna === 'text-del' ? 'from-red-700 to-red-500' : st.warna === 'text-done' ? 'from-emerald-700 to-emerald-500' : 'from-blue-700 to-sky-500'
    return (
      <div className="px-4">
        {/* Sama dengan kartu dompet di Uang. Tekan untuk mengubah pengaturannya. */}
        <button type="button" onClick={() => setFormBucket({ edit: b })} aria-label={`Pengaturan ${b.name}`} className={`block w-full text-left ${warna} ${gradasi}`}>
          <span className="flex items-center justify-between gap-2 text-sm">
            <span className="opacity-85">Sisa {formatBulan(x.s.bulan)}</span>
            <span className="shrink-0 rounded-full bg-white/25 px-2 py-0.5 text-xs font-semibold">{st.label}</span>
          </span>
          <span className="mt-0.5 block text-3xl font-bold tabular-nums">{rupiah(x.s.remaining)}</span>
          <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-white/25">
            <span className="block h-full rounded-full bg-white" style={{ width: `${persen}%` }} />
          </span>
          <span className="mt-1.5 block text-xs">
            {JENIS[b.kind]} · jatuh tempo {formatTanggalRingkas(jatuhTempo(x.s.bulan, b.dueDay))}
          </span>
        </button>
        <p className="mt-1.5 text-center text-xs text-muted">Tekan kartu untuk ubah atau hapus</p>

        <button
          type="button"
          onClick={() => setMembayar(true)}
          disabled={!x.s.remaining}
          className="mt-3 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-done text-sm font-semibold text-white disabled:opacity-40"
        >
          <Wallet size={17} /> Bayar
        </button>

        <div className="my-3 grid grid-cols-3 gap-1 rounded-xl bg-gray-200 p-1">
          {TAB.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tab === t}
              onClick={() => setTab(t)}
              className={`h-9 rounded-lg text-sm font-medium ${tab === t ? 'bg-white text-ink shadow-sm' : 'text-muted'}`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="space-y-3">{tab === 'Pembayaran' ? pembayaran(b, x) : tab === 'Cicilan' ? cicilan(x) : jadwal(x)}</div>
        {tab === 'Cicilan' && <Fab label="Tambah cicilan" onClick={() => setFormItem({ edit: null })} />}
      </div>
    )
  }

  function tagihan() {
    const depan = geserBulan(bulanIni, 1)
    return (
      <TagihanList
        bulan={depan}
        kelompok={[
          {
            judul: 'Cicilan',
            pos: buckets
              .map((b) => ({
                id: b.id,
                nama: b.name,
                sub: `${JENIS[b.kind]} · tgl ${b.dueDay}`,
                jumlah: totalPerBulan([b], items, bayar, bulanIni).find((t) => t.bulan === depan)?.total ?? 0,
              }))
              .filter((p) => p.jumlah > 0),
          },
          {
            judul: 'Rutin (dari centang Kewajiban di Uang)',
            pos: rutin.map((r) => ({
              id: `rutin:${r.nama.toLowerCase()}`,
              nama: r.nama,
              sub: `Terakhir ${formatTanggalRingkas(r.tanggal)}`,
              jumlah: r.jumlah,
            })),
          },
        ]}
      />
    )
  }

  const tombolHapus = 'flex h-11 items-center justify-center gap-2 rounded-xl bg-del/10 font-semibold text-del'

  return (
    <>
      <PageHeader title={aktif ? aktif.name : 'Cicilan'} info="cicilan" right={kembali} />
      {aktif && d ? (
        detail(aktif, d)
      ) : (
        <>
          <div className="mx-4 mb-3 grid grid-cols-2 gap-1 rounded-xl bg-gray-200 p-1">
            {(['Cicilan', 'Tagihan'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={menu === m}
                onClick={() => setMenu(m)}
                className={`h-9 rounded-lg text-sm font-medium ${menu === m ? 'bg-white text-ink shadow-sm' : 'text-muted'}`}
              >
                {m}
              </button>
            ))}
          </div>
          {menu === 'Cicilan' ? daftar() : tagihan()}
        </>
      )}

      <Sheet open={formBucket !== null} title={formBucket?.edit ? `Pengaturan ${formBucket.edit.name}` : 'Tambah Kartu / Pinjaman'} onClose={() => setFormBucket(null)}>
        {formBucket && (
          <BucketForm
            initial={formBucket.edit}
            bulanIni={bulanIni}
            onDone={() => setFormBucket(null)}
            onAskDelete={() => {
              const b = formBucket.edit!
              setFormBucket(null)
              setHapus({
                judul: 'Hapus kartu?',
                pesan: `${b.name} beserta semua cicilan dan riwayat pembayarannya akan dihapus. Catatan pengeluaran di Uang tetap ada.`,
                jalankan: async () => {
                  const r = await track(deleteBucket(b.id), 'Dihapus', 'Menghapus...')
                  if (r.ok) window.history.back()
                },
              })
            }}
          />
        )}
      </Sheet>

      <Sheet open={formItem !== null && aktif !== null} title={formItem?.edit ? 'Edit Cicilan' : 'Tambah Cicilan'} onClose={() => setFormItem(null)}>
        {formItem && aktif && <ItemForm groupId={aktif.id} initial={formItem.edit} bulanIni={bulanIni} onDone={() => setFormItem(null)} />}
      </Sheet>

      <Sheet open={pilihItem !== null} title="Cicilan" onClose={() => setPilihItem(null)}>
        {pilihItem && d && (
          <div className="space-y-4">
            <div>
              <p className="text-2xl font-bold tabular-nums">{rupiah(pilihItem.monthlyAmount)}</p>
              <p className="mb-3 mt-1 break-words font-medium">{pilihItem.name}</p>
              <Rincian
                data={[
                  ['Status', keterangan(pilihItem, d.s.bulan)],
                  ['Tenor', `${pilihItem.tenor} bulan`],
                  ['Mulai', formatBulan(pilihItem.startMonth)],
                  ['Selesai', formatBulan(geserBulan(pilihItem.startMonth, pilihItem.tenor - 1))],
                  ...(pilihItem.principal ? ([['Harga', rupiah(pilihItem.principal)]] as [string, ReactNode][]) : []),
                  ...(pilihItem.ratePct ? ([['Bunga per bulan', `${String(pilihItem.ratePct).replace('.', ',')}%`]] as [string, ReactNode][]) : []),
                  ...(pilihItem.note ? ([['Keterangan', pilihItem.note]] as [string, ReactNode][]) : []),
                ]}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setFormItem({ edit: pilihItem })
                  setPilihItem(null)
                }}
                className="flex h-11 items-center justify-center gap-2 rounded-xl bg-edit/10 font-semibold text-edit"
              >
                <Pencil size={17} /> Edit
              </button>
              <button
                type="button"
                onClick={() => {
                  const i = pilihItem
                  setPilihItem(null)
                  setHapus({
                    judul: 'Hapus cicilan?',
                    pesan: `"${i.name}" akan dihapus permanen.`,
                    jalankan: () => track(deleteItem(i.id), 'Dihapus', 'Menghapus...'),
                  })
                }}
                className={tombolHapus}
              >
                <Trash2 size={17} /> Hapus
              </button>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={pilihBayar !== null} title="Pembayaran" onClose={() => setPilihBayar(null)}>
        {pilihBayar && (
          <div className="space-y-4">
            <div>
              <p className="mb-3 text-2xl font-bold tabular-nums text-done">{rupiah(pilihBayar.amount)}</p>
              <Rincian
                data={[
                  ['Tanggal', formatTanggalRingkas(pilihBayar.paidOn)],
                  ['Untuk tagihan', formatBulan(pilihBayar.month)],
                ]}
              />
            </div>
            <button
              type="button"
              onClick={() => {
                const p = pilihBayar
                setPilihBayar(null)
                setHapus({
                  judul: 'Hapus pembayaran?',
                  pesan: `Pembayaran ${rupiah(p.amount)} dihapus. Catatan pengeluarannya di Uang (kalau ada) ikut terhapus.`,
                  jalankan: () => track(deleteBayar(p.id), 'Dihapus', 'Menghapus...'),
                })
              }}
              className={`w-full ${tombolHapus}`}
            >
              <Trash2 size={17} /> Hapus
            </button>
          </div>
        )}
      </Sheet>

      <Sheet open={membayar && aktif !== null} title={`Bayar ${aktif?.name ?? ''}`} onClose={() => setMembayar(false)}>
        {membayar && aktif && d && (
          <BayarForm bucket={aktif} items={d.i} status={d.s} dompet={dompet} today={today} onDone={() => setMembayar(false)} />
        )}
      </Sheet>

      <ConfirmSheet
        open={hapus !== null}
        title={hapus?.judul ?? ''}
        message={hapus?.pesan ?? ''}
        confirmLabel="Hapus"
        danger
        onClose={() => setHapus(null)}
        onConfirm={() => hapus?.jalankan()}
      />
    </>
  )
}
