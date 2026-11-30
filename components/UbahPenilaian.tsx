'use client'

import { useState, type FormEvent } from 'react'
import { ubahPenilaian } from '@/app/actions/kegiatan'
import { aspekUntuk, type Nilai } from '@/lib/nilai'
import type { Kegiatan } from '@/lib/types'
import { Bintang } from './Bintang'
import { useFeedback } from './Feedback'
import { KotakCatatan } from './KotakCatatan'
import { SubmitButton } from './ui'

/** Perbaiki bintang dan catatan kegiatan di Histori. Yang batal hanya punya catatan. */
export function UbahPenilaian({ item, kategori, onDone }: { item: Kegiatan; kategori: string; onDone: () => void }) {
  const { track } = useFeedback()
  const [bintang, setBintang] = useState<Nilai>(item.nilai ?? {})
  const [catatan, setCatatan] = useState(item.catatan ?? '')
  const [busy, setBusy] = useState(false)
  // Aspek lama tetap ditampilkan walau kategori tempatnya sudah berubah.
  const aspek =
    item.status === 'batal' ? [] : [...new Set([...Object.keys(item.nilai ?? {}), ...aspekUntuk(kategori)])].slice(0, 3)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const nilai = Object.fromEntries(aspek.filter((a) => bintang[a]).map((a) => [a, bintang[a]]))
    const r = await track(ubahPenilaian(item.id, { nilai, catatan }), 'Tersimpan')
    setBusy(false)
    if (r.ok) onDone()
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {aspek.length > 0 && (
        <div className="rounded-2xl border border-line p-3">
          {aspek.map((a) => (
            <Bintang key={a} label={a} value={bintang[a] ?? 0} onChange={(n) => setBintang((b) => ({ ...b, [a]: n }))} />
          ))}
        </div>
      )}
      <KotakCatatan value={catatan} onChange={setCatatan} untuk={item.status === 'batal' ? 'batal' : 'tempat'} />
      <SubmitButton busy={busy}>Simpan</SubmitButton>
    </form>
  )
}
