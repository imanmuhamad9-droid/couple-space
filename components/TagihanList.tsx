'use client'

import { useMemo, useSyncExternalStore } from 'react'
import { formatBulan, rupiah } from '@/lib/format'

export type Pos = { id: string; nama: string; sub: string; jumlah: number }

// Pilihan disimpan di perangkat ini. Yang disimpan yang TIDAK dicentang, supaya pos baru langsung ikut dihitung.
const KUNCI = 'tagihan-tidak-dihitung'
const pendengar = new Set<() => void>()
let cadangan = '[]' // dipakai bila penyimpanan browser diblokir

function baca(): string {
  try {
    return localStorage.getItem(KUNCI) ?? cadangan
  } catch {
    return cadangan
  }
}
function tulis(nilai: string) {
  cadangan = nilai
  try {
    localStorage.setItem(KUNCI, nilai)
  } catch {
    /* tetap berlaku sampai halaman ditutup */
  }
  pendengar.forEach((f) => f())
}
function langganan(f: () => void) {
  pendengar.add(f)
  return () => void pendengar.delete(f)
}

/** Sub menu Tagihan: pilih pos mana saja yang ditotal untuk satu bulan. */
export function TagihanList({ bulan, kelompok }: { bulan: string; kelompok: { judul: string; pos: Pos[] }[] }) {
  const mentah = useSyncExternalStore(langganan, baca, () => '[]')
  const lewati = useMemo(() => {
    try {
      return new Set<string>(JSON.parse(mentah))
    } catch {
      return new Set<string>()
    }
  }, [mentah])

  const semua = kelompok.flatMap((k) => k.pos)
  const dipilih = semua.filter((p) => !lewati.has(p.id))

  function ubah(id: string) {
    const baru = new Set(lewati)
    if (!baru.delete(id)) baru.add(id)
    tulis(JSON.stringify([...baru]))
  }

  return (
    <>
      <section className="mx-4 rounded-2xl bg-gradient-to-br from-blue-700 to-violet-500 p-4 text-white shadow-md">
        <p className="text-sm opacity-85">Total keluar · {formatBulan(bulan)}</p>
        <p className="mt-0.5 text-3xl font-bold tabular-nums">{rupiah(dipilih.reduce((s, p) => s + p.jumlah, 0))}</p>
        <p className="mt-1.5 text-xs">
          {dipilih.length} dari {semua.length} dihitung
        </p>
      </section>

      {kelompok.map((k) => (
        <section key={k.judul} className="mx-4 mt-4">
          <h2 className="mb-1.5 px-3 text-xs font-semibold text-muted">{k.judul}</h2>
          {k.pos.length === 0 ? (
            <p className="px-3 text-sm text-muted">Belum ada.</p>
          ) : (
            <div className="divide-y divide-line overflow-hidden rounded-2xl bg-white shadow-sm">
              {k.pos.map((p) => {
                const aktif = !lewati.has(p.id)
                return (
                  <label key={p.id} className="flex cursor-pointer items-center gap-3 px-3 py-3 active:bg-gray-50">
                    <input type="checkbox" checked={aktif} onChange={() => ubah(p.id)} className="size-5 shrink-0 accent-upload" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-medium">{p.nama}</span>
                      <span className="block truncate text-xs text-muted">{p.sub}</span>
                    </span>
                    <span className={`shrink-0 text-sm font-semibold tabular-nums ${aktif ? '' : 'text-muted line-through'}`}>
                      {rupiah(p.jumlah)}
                    </span>
                  </label>
                )
              })}
            </div>
          )}
        </section>
      ))}
    </>
  )
}
