'use client'

import { LocateFixed, Map as MapIcon, SlidersHorizontal, X } from 'lucide-react'
import dynamic from 'next/dynamic'
import { useMemo, useState, type ReactNode } from 'react'
import { deleteTempat } from '@/app/actions/tempat'
import { useLocation } from '@/hooks/useLocation'
import { KATEGORI, KOTA, TEMPAT_PER_HALAMAN } from '@/lib/constants'
import { formatTanggal } from '@/lib/format'
import { haversineKm } from '@/lib/geo'
import { nilaiTempat } from '@/lib/nilai'
import type { Tempat } from '@/lib/types'
import { useFeedback } from './Feedback'
import { KegiatanForm } from './KegiatanForm'
import { BarisAspek } from './NilaiBintang'
import { PhotoViewer } from './Photos'
import { ConfirmSheet, Sheet } from './Sheet'
import { TempatCard } from './TempatCard'
import { TempatForm } from './TempatForm'
import { Chip, Empty, Fab, Field, InputHapus, PageHeader, Pagination, SearchBox, SubmitButton } from './ui'

// Leaflet butuh browser, jadi dimuat hanya saat peta dibuka.
const MapView = dynamic(() => import('./MapView'), {
  ssr: false,
  loading: () => <div className="fixed inset-0 z-50 grid place-items-center bg-gray-200 text-muted">Memuat peta...</div>,
})

type Urut = 'nama' | 'baru' | 'dekat' | 'sering' | 'bintang'
type Kunjungan = '' | 'sudah' | 'belum'

const URUTAN: { id: Urut; label: string }[] = [
  { id: 'nama', label: 'Nama A-Z' },
  { id: 'baru', label: 'Terbaru ditambahkan' },
  { id: 'dekat', label: 'Terdekat' },
  { id: 'sering', label: 'Paling sering' },
  { id: 'bintang', label: 'Bintang tertinggi' },
]

const BINTANG = [
  { id: 0, label: 'Semua' },
  { id: 3, label: '★ 3+' },
  { id: 4, label: '★ 4+' },
  { id: 4.5, label: '★ 4,5+' },
]

const KUNJUNGAN: { id: Kunjungan; label: string }[] = [
  { id: '', label: 'Semua' },
  { id: 'sudah', label: 'Sudah dikunjungi' },
  { id: 'belum', label: 'Belum' },
]

function Kelompok({ judul, children }: { judul: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-sm font-medium text-muted">{judul}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  )
}

export function TempatList({ items, today }: { items: Tempat[]; today: string }) {
  const { track, toast } = useFeedback()
  const { me, locating, locate, setManual } = useLocation()
  const [q, setQ] = useState('')
  const [kategori, setKategori] = useState('')
  const [kota, setKota] = useState('')
  const [page, setPage] = useState(0)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Tempat | null>(null)
  const [deleting, setDeleting] = useState<Tempat | null>(null)
  const [viewerId, setViewerId] = useState<string | null>(null)
  const [manualOpen, setManualOpen] = useState(false)
  const [manualText, setManualText] = useState('')
  const [mapOpen, setMapOpen] = useState(false)
  const [urut, setUrut] = useState<Urut>('nama')
  const [filterOpen, setFilterOpen] = useState(false)
  const [bintang, setBintang] = useState(0)
  const [kunjungan, setKunjungan] = useState<Kunjungan>('')
  const [rencana, setRencana] = useState<Tempat | null>(null)
  const [ulasan, setUlasan] = useState<Tempat | null>(null)

  // Chip hanya tampil untuk nilai yang punya data; urutan mengikuti daftar tetap.
  const kategoriAda = KATEGORI.filter((k) => items.some((t) => t.kategori === k))
  const kotaCount = new Map<string, number>()
  for (const t of items) kotaCount.set(t.kota, (kotaCount.get(t.kota) ?? 0) + 1)
  const kotaAda = KOTA.filter((k) => kotaCount.has(k))

  const rows = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    const list = items
      .filter((t) => (!kategori || t.kategori === kategori) && (!kota || t.kota === kota))
      .filter((t) => !kunjungan || (kunjungan === 'sudah') === t.kunjungan > 0)
      .filter((t) => !bintang || (nilaiTempat(t.ulasan) ?? 0) >= bintang)
      .filter((t) => {
        const h = `${t.nama} ${t.kategori} ${t.kota}`.toLowerCase()
        return words.every((w) => h.includes(w))
      })
      .map((t) => ({
        t,
        km: me && t.lat !== null && t.lng !== null ? haversineKm(me, { lat: t.lat, lng: t.lng }) : null,
      }))
    const byNama = (a: (typeof list)[number], b: (typeof list)[number]) => a.t.nama.localeCompare(b.t.nama, 'id')
    list.sort((a, b) => {
      if (urut === 'dekat' && me) return (a.km ?? Infinity) - (b.km ?? Infinity) || byNama(a, b)
      if (urut === 'baru') return b.t.createdAt.localeCompare(a.t.createdAt) || byNama(a, b)
      if (urut === 'sering') return b.t.kunjungan - a.t.kunjungan || byNama(a, b)
      if (urut === 'bintang') return (nilaiTempat(b.t.ulasan) ?? 0) - (nilaiTempat(a.t.ulasan) ?? 0) || byNama(a, b)
      return byNama(a, b)
    })
    return list
  }, [items, q, kategori, kota, kunjungan, bintang, me, urut])

  const pages = Math.max(1, Math.ceil(rows.length / TEMPAT_PER_HALAMAN))
  const cur = Math.min(page, pages - 1)
  const visible = rows.slice(cur * TEMPAT_PER_HALAMAN, (cur + 1) * TEMPAT_PER_HALAMAN)
  const viewerFotos = viewerId ? (items.find((t) => t.id === viewerId)?.fotos ?? []) : []

  function openForm(t: Tempat | null) {
    setEditing(t)
    setFormOpen(true)
  }

  async function onLocate() {
    const ok = await locate()
    if (ok) toast('Lokasi ditemukan')
    else setManualOpen(true)
  }

  const reset = () => setPage(0)

  async function pilihUrut(u: Urut) {
    setUrut(u)
    reset()
    if (u === 'dekat' && !me) {
      setFilterOpen(false) // GPS gagal membuka isian manual
      await onLocate()
    }
  }

  // Filter yang sedang aktif: jadi hitungan di tombol dan chip yang bisa dibuang.
  const aktif = [
    urut !== 'nama' && { label: URUTAN.find((o) => o.id === urut)!.label, buang: () => setUrut('nama') },
    bintang > 0 && { label: BINTANG.find((o) => o.id === bintang)!.label, buang: () => setBintang(0) },
    kunjungan !== '' && { label: KUNJUNGAN.find((o) => o.id === kunjungan)!.label, buang: () => setKunjungan('') },
    kategori !== '' && { label: kategori, buang: () => setKategori('') },
    kota !== '' && { label: kota, buang: () => setKota('') },
  ].filter((x) => x !== false)

  function resetFilter() {
    setUrut('nama')
    setBintang(0)
    setKunjungan('')
    setKategori('')
    setKota('')
    reset()
  }

  return (
    <>
      <PageHeader
        title="Database"
        info="database"
        right={
          <>
            <button
              type="button"
              onClick={() => setMapOpen(true)}
              aria-label="Buka peta"
              className="grid size-11 place-items-center rounded-full bg-gray-200 text-muted"
            >
              <MapIcon size={17} />
            </button>
            <button
              type="button"
              onClick={onLocate}
              disabled={locating}
              aria-label="Ambil lokasi saya"
              className={`grid size-11 place-items-center rounded-full ${me ? 'bg-upload text-white' : 'bg-gray-200 text-muted'} ${locating ? 'animate-pulse' : ''}`}
            >
              <LocateFixed size={17} />
            </button>
          </>
        }
      />
      <SearchBox
        value={q}
        onChange={(v) => {
          setQ(v)
          reset()
        }}
        placeholder="Cari nama, kategori, kota..."
        right={
          <button
            type="button"
            onClick={() => setFilterOpen(true)}
            className={`flex h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-sm font-medium ${
              aktif.length ? 'border-upload bg-upload/10 text-upload' : 'border-line bg-white text-muted'
            }`}
          >
            <SlidersHorizontal size={16} /> Filter{aktif.length ? ` (${aktif.length})` : ''}
          </button>
        }
      />

      {aktif.length > 0 && (
        <div className="mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
          {aktif.map((f) => (
            <button
              key={f.label}
              type="button"
              onClick={() => {
                f.buang()
                reset()
              }}
              aria-label={`Buang filter ${f.label}`}
              className="flex shrink-0 items-center gap-1 rounded-full bg-upload px-3 py-1.5 text-sm font-medium text-white"
            >
              {f.label} <X size={14} />
            </button>
          ))}
        </div>
      )}

      {visible.length === 0 ? (
        <Empty>{items.length === 0 ? 'Belum ada tempat. Tekan + untuk menambah.' : 'Tidak ada yang cocok.'}</Empty>
      ) : (
        <div className="space-y-2 px-4">
          {visible.map(({ t, km }) => (
            <TempatCard
              key={t.id}
              tempat={t}
              km={km}
              onEdit={() => openForm(t)}
              onDelete={() => setDeleting(t)}
              onOpenPhoto={() => setViewerId(t.id)}
              onPlan={() => setRencana(t)}
              onUlasan={() => setUlasan(t)}
            />
          ))}
        </div>
      )}

      <Pagination page={cur} pages={pages} onChange={setPage} />
      <Fab label="Tambah tempat" onClick={() => openForm(null)} />

      <Sheet open={formOpen} title={editing ? 'Edit Tempat' : 'Tambah Tempat'} onClose={() => setFormOpen(false)}>
        <TempatForm initial={editing} onDone={() => setFormOpen(false)} />
      </Sheet>

      <Sheet open={ulasan !== null} title={ulasan?.nama ?? ''} onClose={() => setUlasan(null)}>
        {ulasan && (
          <div className="space-y-3 text-sm">
            <p className="text-muted">
              {ulasan.kategori} · {ulasan.kota}
              {ulasan.buka && ulasan.tutup ? ` · Buka ${ulasan.buka} - ${ulasan.tutup}` : ''}
              {ulasan.kunjungan > 0 ? ` · ${ulasan.kunjungan}× dikunjungi` : ' · belum dikunjungi'}
            </p>
            {!ulasan.ulasan?.length && <p className="text-muted">Belum ada penilaian.</p>}
            <ul className="space-y-2">
              {ulasan.ulasan?.map((u) => (
                <li key={u.id} className="rounded-xl bg-gray-100 p-3">
                  <p className="font-semibold">{formatTanggal(u.tanggal)}</p>
                  <BarisAspek nilai={u.nilai} />
                  {u.catatan && <p className="mt-1 break-words">Keterangan: {u.catatan}</p>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Sheet>

      <Sheet open={rencana !== null} title="Jadikan Rencana" onClose={() => setRencana(null)}>
        {rencana && (
          <KegiatanForm initial={null} today={today} tempat={items} tempatAwal={rencana} onDone={() => setRencana(null)} />
        )}
      </Sheet>

      <ConfirmSheet
        open={deleting !== null}
        title="Hapus tempat?"
        message={`"${deleting?.nama ?? ''}" beserta fotonya akan dihapus permanen.`}
        confirmLabel="Hapus"
        danger
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && track(deleteTempat(deleting.id), 'Dihapus', 'Menghapus...')}
      />

      <Sheet open={filterOpen} title="Filter" onClose={() => setFilterOpen(false)} bebasTutup>
        <div className="space-y-4">
          <Kelompok judul="Urutkan">
            {URUTAN.map((o) => (
              <Chip key={o.id} active={urut === o.id} onClick={() => pilihUrut(o.id)}>
                {o.label}
              </Chip>
            ))}
          </Kelompok>
          <Kelompok judul="Bintang minimal">
            {BINTANG.map((o) => (
              <Chip key={o.id} active={bintang === o.id} onClick={() => (setBintang(o.id), reset())}>
                {o.label}
              </Chip>
            ))}
          </Kelompok>
          <Kelompok judul="Kunjungan">
            {KUNJUNGAN.map((o) => (
              <Chip key={o.id} active={kunjungan === o.id} onClick={() => (setKunjungan(o.id), reset())}>
                {o.label}
              </Chip>
            ))}
          </Kelompok>
          {kategoriAda.length > 0 && (
            <Kelompok judul="Kategori">
              {['', ...kategoriAda].map((k) => (
                <Chip key={k} active={kategori === k} onClick={() => (setKategori(k), reset())}>
                  {k || 'Semua'}
                </Chip>
              ))}
            </Kelompok>
          )}
          {kotaAda.length > 0 && (
            <Kelompok judul="Kota">
              {['', ...kotaAda].map((k) => (
                <Chip key={k} active={kota === k} onClick={() => (setKota(k), reset())}>
                  {k ? `${k} (${kotaCount.get(k)})` : 'Semua'}
                </Chip>
              ))}
            </Kelompok>
          )}
          <div className="sticky bottom-0 grid grid-cols-2 gap-3 bg-white pt-2">
            <button type="button" onClick={resetFilter} className="h-11 rounded-xl bg-gray-100 font-semibold">
              Reset
            </button>
            <button type="button" onClick={() => setFilterOpen(false)} className="h-11 rounded-xl bg-upload font-semibold text-white">
              Lihat {rows.length} tempat
            </button>
          </div>
        </div>
      </Sheet>

      <Sheet open={manualOpen} title="Isi lokasi kamu" onClose={() => setManualOpen(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (setManual(manualText)) {
              setManualOpen(false)
              toast('Lokasi tersimpan')
            } else {
              toast('Koordinat tidak terbaca')
            }
          }}
          className="space-y-3"
        >
          <p className="text-sm text-muted">
            GPS tidak bisa dipakai. Tempel koordinat (contoh: -6.2088, 106.8456) atau link Google Maps yang berisi
            koordinat.
          </p>
          <Field label="Koordinat atau link Maps">
            <InputHapus
              required
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              onHapus={() => setManualText('')}
            />
          </Field>
          <SubmitButton busy={false}>Simpan lokasi</SubmitButton>
        </form>
      </Sheet>

      {mapOpen && (
        <MapView
          places={rows.map(({ t, km }) => ({ tempat: t, km }))}
          me={me}
          onLocate={onLocate}
          onClose={() => setMapOpen(false)}
        />
      )}

      {viewerId && <PhotoViewer fotos={viewerFotos} startIndex={0} onClose={() => setViewerId(null)} />}
    </>
  )
}
