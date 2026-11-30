'use client'

import { CalendarPlus, ExternalLink, ImageIcon, Pencil, Trash2 } from 'lucide-react'
import { mapsUrl } from '@/lib/geo'
import { nilaiTempat } from '@/lib/nilai'
import type { Tempat } from '@/lib/types'
import { NilaiBintang } from './NilaiBintang'
import { UploadButton } from './Photos'

const icon = 'grid size-10 place-items-center rounded-full'

/** Kartu ringkas: foto kecil + info di kiri-atas, baris tombol di bawah. */
export function TempatCard({
  tempat: t,
  km,
  onEdit,
  onDelete,
  onOpenPhoto,
  onPlan,
  onUlasan,
}: {
  tempat: Tempat
  km: number | null
  onEdit: () => void
  onDelete: () => void
  onOpenPhoto: () => void
  onPlan: () => void
  onUlasan: () => void
}) {
  const first = t.fotos[0]
  const jam = t.buka && t.tutup ? `Buka ${t.buka} - ${t.tutup}` : 'Jam belum diisi'
  const jarak =
    t.lat === null || t.lng === null ? 'Koordinat belum ada' : km !== null ? `± ${km.toFixed(1)} km dari kamu` : null

  const rata = nilaiTempat(t.ulasan)

  return (
    <article
      // Tekan kartunya untuk melihat data dan penilaian; tombol dan tautan di dalamnya tetap jalan sendiri.
      onClick={(e) => {
        if (!(e.target as Element).closest('button, a, input, label, [role="dialog"]')) onUlasan()
      }}
      className="relative cursor-pointer rounded-2xl bg-white p-3 shadow-sm"
    >
      {t.kunjungan > 0 && (
        <span
          title={`Dikunjungi ${t.kunjungan} kali`}
          aria-label={`Dikunjungi ${t.kunjungan} kali`}
          className="absolute right-3 top-3 grid h-6 min-w-6 place-items-center rounded-full bg-done px-1.5 text-xs font-bold tabular-nums text-white"
        >
          {t.kunjungan}
        </span>
      )}
      <div className="flex gap-2.5">
        <button
          type="button"
          onClick={onOpenPhoto}
          disabled={!first}
          aria-label={first ? `Lihat ${t.fotos.length} foto` : 'Belum ada foto'}
          className="relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-lg bg-gray-200 text-gray-400"
        >
          {first ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={first.url} alt="" loading="lazy" className="size-full object-cover" />
          ) : (
            <ImageIcon size={22} />
          )}
          {t.fotos.length > 1 && (
            <span className="absolute bottom-0.5 right-0.5 rounded-full bg-black/60 px-1 text-xs text-white">
              {t.fotos.length}
            </span>
          )}
        </button>

        <div className="min-w-0 flex-1">
          <h3 className="break-words pr-9 text-base font-semibold leading-snug">
            <button type="button" onClick={onUlasan} className="text-left">
              {t.nama}
            </button>
            {rata !== null && <NilaiBintang nilai={rata} />}
          </h3>
          <p className="truncate text-xs text-muted">
            {t.kategori} · {t.kota}
          </p>
          <p className="truncate text-xs text-muted">{jam}</p>
          {jarak && (
            <p className={`truncate text-xs ${km !== null ? 'font-medium text-upload' : 'text-muted'}`}>{jarak}</p>
          )}
        </div>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-1">
        <a
          href={mapsUrl(t)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-upload/10 px-3 text-xs font-medium text-upload"
        >
          <ExternalLink size={14} /> Buka di Maps
        </a>
        <span className="ml-auto flex gap-1">
          <UploadButton kind="tempat" ownerId={t.id} />
          <button type="button" aria-label="Edit" onClick={onEdit} className={`${icon} bg-edit/10 text-edit`}>
            <Pencil size={15} />
          </button>
          <button type="button" aria-label="Hapus" onClick={onDelete} className={`${icon} bg-del/10 text-del`}>
            <Trash2 size={15} />
          </button>
        </span>
      </div>

      <button
        type="button"
        onClick={onPlan}
        className="mt-1.5 flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-gray-100 text-xs font-medium active:opacity-80"
      >
        <CalendarPlus size={14} /> Jadikan rencana
      </button>
    </article>
  )
}
