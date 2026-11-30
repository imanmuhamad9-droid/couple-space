'use client'

import { SlidersHorizontal } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { batalKegiatan, deleteKegiatan, markTerlaksana, reorderKegiatan } from '@/app/actions/kegiatan'
import { useDragReorder } from '@/hooks/useDragReorder'
import { useMinute } from '@/hooks/useMinute'
import { ITEM_PER_HALAMAN } from '@/lib/constants'
import { formatBulan, formatBulanRingkas, formatTanggal, formatTanggalHariRingkas, formatTanggalPanjang, formatTanggalSingkat, nowJakarta, rupiah } from '@/lib/format'
import { mapsUrl } from '@/lib/geo'
import { kegiatanBerlangsung, moveItem, sudahTerlewat } from '@/lib/schedule'
import type { Dompet, Kegiatan, TempatRingkas } from '@/lib/types'
import { useFeedback } from './Feedback'
import { KegiatanCard } from './KegiatanCard'
import { KegiatanDetail } from './KegiatanDetail'
import { KegiatanForm } from './KegiatanForm'
import { PhotoViewer } from './Photos'
import { SelesaiForm } from './SelesaiForm'
import { UbahPenilaian } from './UbahPenilaian'
import { ConfirmSheet, Sheet } from './Sheet'
import { Chip, Empty, Fab, PageHeader, Pagination, SearchBox } from './ui'

type Mode = 'rencana' | 'histori'
type Override = { tanggal: string; jam: string }


/** "2 terlaksana · 1 batal · Rp 50.000" untuk judul satu hari di Histori. Yang batal tidak dihitung uangnya. */
function ringkasanHari(items: Kegiatan[]) {
  const jadi = items.filter((k) => k.status !== 'batal')
  return `${jadi.length} terlaksana · ${items.length - jadi.length} batal · ${rupiah(jadi.reduce((s, k) => s + k.budget, 0))}`
}

function haystack(k: Kegiatan) {
  return [
    k.tanggal,
    formatTanggal(k.tanggal),
    formatTanggalPanjang(k.tanggal),
    formatTanggalSingkat(k.tanggal),
    k.jam,
    k.kegiatan,
    k.lokasi,
    String(k.budget),
    k.budget > 0 ? rupiah(k.budget) : '',
    k.status,
  ]
    .join(' ')
    .toLowerCase()
}

export function KegiatanList({
  mode,
  items,
  today,
  tempat,
  dompet = [],
  selesaiHariIni = [],
  bulan,
}: {
  mode: Mode
  items: Kegiatan[]
  today: string
  tempat: TempatRingkas[]
  /** Hanya Rencana: untuk mencatat pengeluaran saat menandai terlaksana. */
  dompet?: Dompet[]
  /** Hanya Rencana: jam kegiatan hari ini yang sudah diceklis. */
  selesaiHariIni?: string[]
  /** Hanya Histori: bulan yang dimuat (null = semua) dan daftar bulan yang ada isinya. */
  bulan?: { aktif: string | null; ada: string[] }
}) {
  const { track } = useFeedback()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<'' | 'terlaksana' | 'batal'>('')
  const [filterOpen, setFilterOpen] = useState(false)
  const router = useRouter()
  const [page, setPage] = useState(0)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Kegiatan | null>(null)
  const [confirm, setConfirm] = useState<{ kind: 'done' | 'delete'; item: Kegiatan } | null>(null)
  const [viewer, setViewer] = useState<{ ownerId: string; index: number; back?: boolean } | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [nilaiId, setNilaiId] = useState<string | null>(null)

  // Hasil geser ditampilkan langsung (optimistis) sampai data dari server tiba.
  const [lastItems, setLastItems] = useState(items)
  const [over, setOver] = useState<Map<string, Override>>(new Map())
  if (items !== lastItems) {
    setLastItems(items)
    setOver(new Map())
  }

  const merged = useMemo(
    () =>
      items
        .map((i) => ({ ...i, ...over.get(i.id) }))
        // Histori: terbaru di atas. Rencana: terdekat di atas.
        .sort(
          (a, b) =>
            (mode === 'histori' ? -1 : 1) * (a.tanggal.localeCompare(b.tanggal) || a.jam.localeCompare(b.jam)),
        ),
    [items, over, mode],
  )

  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const filtered = useMemo(
    () => merged.filter((k) => (!status || k.status === status) && words.every((w) => haystack(k).includes(w))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [merged, q, status],
  )

  function pilihBulan(b: string) {
    setPage(0)
    router.replace(`/histori?bulan=${b}`, { scroll: false })
  }

  // 20 kartu per halaman; satu hari bisa terbelah di batas halaman.
  const pages = Math.max(1, Math.ceil(filtered.length / ITEM_PER_HALAMAN))
  const cur = Math.min(page, pages - 1)
  const pageItems = filtered.slice(cur * ITEM_PER_HALAMAN, (cur + 1) * ITEM_PER_HALAMAN)
  const visibleDays = [...new Set(pageItems.map((k) => k.tanggal))]

  const { dragId, dy, target, bind } = useDragReorder({
    enabled: mode === 'rencana' && words.length === 0,
    onDrop: async (id, day, idx) => {
      // idx dihitung di antara kartu yang tampil; tambahkan kartu hari itu yang ada di halaman sebelumnya.
      const firstShown = pageItems.find((k) => k.tanggal === day)
      const offset = firstShown ? merged.filter((k) => k.tanggal === day).findIndex((k) => k.id === firstShown.id) : 0
      const changes = moveItem(
        merged.map((k) => ({ id: k.id, tanggal: k.tanggal, jam: k.jam, done: false })),
        id,
        day,
        idx + offset,
      )
      if (changes.length === 0) return
      setOver((prev) => {
        const m = new Map(prev)
        for (const c of changes) m.set(c.id, { tanggal: c.tanggal, jam: c.jam })
        return m
      })
      const r = await track(reorderKegiatan(changes), undefined, 'Menyimpan urutan...')
      if (!r.ok) setOver(new Map())
    },
  })

  // Kartu yang sedang berlangsung (hanya di Rencana). minute = 0 di server/hidrasi: belum ada sorotan.
  const minute = useMinute()
  const now = mode === 'rencana' && minute !== 0 ? nowJakarta(minute * 60_000) : null
  const aktifId = now ? kegiatanBerlangsung(merged, now.tanggal, now.menit, selesaiHariIni) : null
  const terlewat = (k: Kegiatan) =>
    mode === 'rencana' &&
    (now ? sudahTerlewat(k, merged, now.tanggal, now.menit, selesaiHariIni) : k.tanggal < today)

  const tempatById = useMemo(() => new Map(tempat.map((t) => [t.id, t])), [tempat])

  const mapsFor = (k: Kegiatan) =>
    k.tempatId && tempatById.has(k.tempatId) ? mapsUrl(tempatById.get(k.tempatId)!) : undefined
  const detail = detailId ? (merged.find((k) => k.id === detailId) ?? null) : null

  const dinilai = nilaiId ? (merged.find((k) => k.id === nilaiId) ?? null) : null
  const viewerFotos = viewer ? (merged.find((k) => k.id === viewer.ownerId)?.fotos ?? []).filter((f) => !f.pdf) : []
  const title = mode === 'rencana' ? 'Rencana' : 'Histori'

  function openForm(k: Kegiatan | null) {
    setEditing(k)
    setFormOpen(true)
  }

  return (
    <>
      <PageHeader title={title} info={mode} />
      <SearchBox
        value={q}
        onChange={(v) => {
          setQ(v)
          setPage(0)
        }}
        placeholder={mode === 'histori' ? 'Cari...' : 'Cari kegiatan, lokasi, tanggal...'}
        right={
          bulan && (
            <button
              type="button"
              onClick={() => setFilterOpen(true)}
              aria-label="Filter bulan dan status"
              className={`flex h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-sm font-medium ${
                status ? 'border-upload bg-upload/10 text-upload' : 'border-line bg-white text-muted'
              }`}
            >
              <SlidersHorizontal size={16} />
              {bulan.aktif ? formatBulanRingkas(bulan.aktif) : 'Semua bulan'}
              {status && ` · ${status === 'batal' ? 'Batal' : 'Terlaksana'}`}
            </button>
          )
        }
      />
      {bulan?.aktif && words.length > 0 && (
        <p className="mb-3 text-center">
          <button type="button" onClick={() => pilihBulan('semua')} className="text-sm font-semibold text-upload">
            Cari di semua bulan
          </button>
        </p>
      )}

      {filtered.length === 0 ? (
        <Empty>
          {items.length === 0
            ? mode === 'rencana'
              ? 'Belum ada rencana. Tekan + untuk menambah.'
              : bulan?.aktif
                ? 'Tidak ada kegiatan di bulan ini.'
                : 'Belum ada kegiatan yang terlaksana.'
            : 'Tidak ada yang cocok.'}
        </Empty>
      ) : (
        visibleDays.map((day) => {
          const dayItems = pageItems.filter((k) => k.tanggal === day)
          const t = target?.day === day ? target : null
          let k = 0
          const bar = <div className="my-0.5 h-1 rounded-full bg-upload" />
          return (
            <section
              key={day}
              data-day={day}
              className={`mx-3 mb-3 rounded-2xl p-1 transition-colors ${t ? 'bg-upload/10' : ''}`}
            >
              <div className="mb-1.5 flex items-baseline justify-between gap-2 px-3 text-xs font-semibold">
                <h2 className="min-w-0 truncate text-muted">{formatTanggalHariRingkas(day)}</h2>
                {/* Dihitung dari semua kegiatan hari itu, bukan hanya yang tampil di halaman ini. */}
                <span className="shrink-0 font-normal tabular-nums text-muted">
                  {mode === 'rencana'
                    ? `${merged.filter((x) => x.tanggal === day).length} rencana`
                    : ringkasanHari(merged.filter((x) => x.tanggal === day))}
                </span>
              </div>
              <div className="divide-y divide-line rounded-2xl bg-white shadow-sm [&>*:first-child>article]:rounded-t-2xl [&>*:last-child>article]:rounded-b-2xl">
                {dayItems.map((item) => {
                  const isDragged = item.id === dragId
                  const before = !isDragged && t?.idx === k ? bar : null
                  if (!isDragged) k++
                  return (
                    <div key={item.id}>
                      {before}
                      <KegiatanCard
                        item={item}
                        mode={mode}
                        dragging={isDragged}
                        active={item.id === aktifId}
                        terlewat={terlewat(item)}
                        mapsHref={mapsFor(item)}
                        style={isDragged ? { transform: `translateY(${dy}px)` } : undefined}
                        dragProps={mode === 'rencana' ? bind(item.id) : undefined}
                        onDone={() => setConfirm({ kind: 'done', item })}
                        onEdit={() => openForm(item)}
                        onDelete={() => setConfirm({ kind: 'delete', item })}
                        onOpenDetail={() => setDetailId(item.id)}
                      />
                    </div>
                  )
                })}
                {t && t.idx === k && bar}
              </div>
            </section>
          )
        })
      )}

      <Pagination page={cur} pages={pages} onChange={setPage} />

      {bulan && (
        <Sheet open={filterOpen} title="Filter" onClose={() => setFilterOpen(false)} bebasTutup>
          <div className="space-y-4">
            <div>
              <p className="mb-1.5 text-sm font-medium text-muted">Status</p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['', 'Semua'],
                    ['terlaksana', 'Terlaksana'],
                    ['batal', 'Batal'],
                  ] as const
                ).map(([id, label]) => (
                  <Chip
                    key={id}
                    active={status === id}
                    onClick={() => {
                      setStatus(id)
                      setPage(0)
                    }}
                  >
                    {label}
                  </Chip>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1.5 text-sm font-medium text-muted">Bulan</p>
              <div className="flex flex-wrap gap-2">
                <Chip active={bulan.aktif === null} onClick={() => pilihBulan('semua')}>
                  Semua bulan
                </Chip>
                {bulan.ada.map((b) => (
                  <Chip key={b} active={bulan.aktif === b} onClick={() => pilihBulan(b)}>
                    {formatBulan(b)}
                  </Chip>
                ))}
              </div>
            </div>
            <button type="button" onClick={() => setFilterOpen(false)} className="h-11 w-full rounded-xl bg-upload font-semibold text-white">
              Tutup
            </button>
          </div>
        </Sheet>
      )}
      {mode === 'rencana' && <Fab label="Tambah rencana" onClick={() => openForm(null)} />}

      <Sheet open={formOpen} title={editing ? 'Edit Rencana' : 'Tambah Rencana'} onClose={() => setFormOpen(false)}>
        <KegiatanForm initial={editing} today={today} tempat={tempat} onDone={() => setFormOpen(false)} />
      </Sheet>

      <Sheet open={confirm?.kind === 'done'} title="Tandai kegiatan" onClose={() => setConfirm(null)}>
        {confirm?.kind === 'done' && (
          <SelesaiForm
            item={confirm.item}
            tempat={tempat}
            dompet={dompet}
            onCancel={() => setConfirm(null)}
            onConfirm={(h) => {
              const id = confirm.item.id
              setConfirm(null)
              track(
                h.batal ? batalKegiatan(id, h.catatan) : markTerlaksana(id, h.tempatId, h.pengeluaran, h.penilaian),
                'Pindah ke Histori',
                'Memproses...',
              )
            }}
          />
        )}
      </Sheet>
      <ConfirmSheet
        open={confirm?.kind === 'delete'}
        title="Hapus rencana?"
        message={`"${confirm?.item.kegiatan ?? ''}" beserta fotonya akan dihapus permanen.`}
        confirmLabel="Hapus"
        danger
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm && track(deleteKegiatan(confirm.item.id), 'Dihapus', 'Menghapus...')}
      />

      <Sheet open={detail !== null} title={detail?.kegiatan ?? ''} onClose={() => setDetailId(null)}>
        {detail && (
          <KegiatanDetail
            item={detail}
            onUbahPenilaian={
              mode === 'histori'
                ? () => {
                    setDetailId(null)
                    setNilaiId(detail.id)
                  }
                : undefined
            }
            mapsHref={mapsFor(detail)}
            onOpenPhoto={(index) => {
              // Penampil foto layar penuh ada di bawah sheet, jadi sheet ditutup dulu dan dibuka lagi saat penampil ditutup.
              setDetailId(null)
              setViewer({ ownerId: detail.id, index, back: true })
            }}
          />
        )}
      </Sheet>

      <Sheet open={dinilai !== null} title="Ubah penilaian" onClose={() => setNilaiId(null)}>
        {dinilai && (
          <UbahPenilaian
            item={dinilai}
            kategori={tempatById.get(dinilai.tempatId ?? '')?.kategori ?? ''}
            onDone={() => setNilaiId(null)}
          />
        )}
      </Sheet>

      {viewer && (
        <PhotoViewer
          fotos={viewerFotos}
          startIndex={viewer.index}
          onClose={() => {
            if (viewer.back) setDetailId(viewer.ownerId)
            setViewer(null)
          }}
        />
      )}
    </>
  )
}
