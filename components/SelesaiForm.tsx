'use client'

import { useState } from 'react'
import { angka, kapitalAwal } from '@/lib/format'
import { aspekUntuk, rataRata, tulisNilai, type Nilai } from '@/lib/nilai'
import type { Dompet, Kegiatan, TempatRingkas } from '@/lib/types'
import { Bintang } from './Bintang'
import { PlaceSuggest } from './PlaceSuggest'
import { Field, inputCls } from './ui'

export type HasilSelesai =
  | { batal: true; catatan: string }
  | {
      batal: false
      tempatId: string | null
      pengeluaran: { jumlah: number; dompetId: string } | null
      penilaian: { nilai: Nilai; catatan: string }
    }

/**
 * Isi sheet ceklis: terlaksana atau batal. Saat terlaksana boleh sekaligus memilih tempat (tercatat sebagai
 * kunjungan), menilai tempatnya, dan mencatat pengeluaran ke Uang. Semuanya boleh dilewati.
 */
export function SelesaiForm({
  item,
  tempat,
  dompet,
  onCancel,
  onConfirm,
}: {
  item: Kegiatan
  tempat: TempatRingkas[]
  dompet: Dompet[]
  onCancel: () => void
  onConfirm: (hasil: HasilSelesai) => void
}) {
  const linked = tempat.find((t) => t.id === item.tempatId) ?? null
  const [batal, setBatal] = useState(false)
  const [text, setText] = useState('')
  const [picked, setPicked] = useState<TempatRingkas | null>(null)
  const [bintang, setBintang] = useState<Nilai>({})
  const [catatan, setCatatan] = useState('')
  const [digits, setDigits] = useState(item.budget > 0 ? String(item.budget) : '')
  const [dompetId, setDompetId] = useState(dompet[0]?.id ?? '')

  const dikunjungi = linked ?? picked
  // Tempat di luar Database tetap bisa dinilai, dengan aspek umum.
  const aspek = aspekUntuk(dikunjungi?.kategori ?? '')
  const terisi = Object.fromEntries(aspek.filter((a) => bintang[a]).map((a) => [a, bintang[a]]))
  const rata = rataRata(Object.values(terisi))

  const pilih = (nilai: boolean, label: string, on: string) => (
    <button
      type="button"
      onClick={() => setBatal(nilai)}
      aria-pressed={batal === nilai}
      className={`h-11 rounded-xl text-sm font-semibold ${batal === nilai ? on : 'bg-gray-100 text-muted'}`}
    >
      {label}
    </button>
  )

  const kotakCatatan = (label: string, contoh: string) => (
    <Field label={label}>
      <textarea
        rows={2}
        maxLength={500}
        value={catatan}
        onChange={(e) => setCatatan(kapitalAwal(e.target.value))}
        placeholder={contoh}
        className={`${inputCls.replace('h-11', 'min-h-16')} py-2`}
      />
    </Field>
  )

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {pilih(false, 'Terlaksana', 'bg-done text-white')}
        {pilih(true, 'Batal terlaksana', 'bg-del text-white')}
      </div>

      {batal ? (
        kotakCatatan('Catatan', 'Contoh: Hujan, DP 100.000 hangus')
      ) : (
        <>
          {linked ? (
            <p className="rounded-xl bg-done/10 px-3 py-2 text-sm text-done">
              Kunjungan ke <strong>{linked.nama}</strong> akan bertambah 1.
            </p>
          ) : (
            <PlaceSuggest
              label="Di tempat mana?"
              places={tempat}
              value={text}
              picked={picked}
              onText={(v) => {
                setText(v)
                if (picked && v !== picked.nama) setPicked(null)
              }}
              onPick={(t) => {
                setPicked(t)
                setText(t.nama)
              }}
              placeholder="Ketik nama tempat dari Database"
              maxLength={150}
            />
          )}

          <div className="rounded-2xl border border-line p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold">Penilaian tempat</p>
              {rata !== null && <p className="text-sm font-semibold text-amber-600">Rata-rata {tulisNilai(rata)}</p>}
            </div>
            {aspek.map((a) => (
              <Bintang key={a} label={a} value={bintang[a] ?? 0} onChange={(n) => setBintang((b) => ({ ...b, [a]: n }))} />
            ))}
          </div>
          {kotakCatatan('Catatan', 'Contoh: Kopinya enak, parkir sempit')}

          {dompet.length > 0 && (
            <div>
              <Field label="Habis berapa? (Rp)">
                <input
                  inputMode="numeric"
                  autoComplete="off"
                  value={digits ? angka(Number(digits)) : ''}
                  onChange={(e) => setDigits(e.target.value.replace(/\D/g, '').slice(0, 9))}
                  placeholder="0"
                  className={inputCls}
                />
              </Field>
              <p className="mt-1 text-xs text-muted">Diisi = masuk ke Uang keluar. Kosongkan kalau sudah kamu catat di Uang.</p>
            </div>
          )}
          {Number(digits) > 0 && dompet.length > 0 && (
            <Field label="Dari dompet">
              <select required value={dompetId} onChange={(e) => setDompetId(e.target.value)} className={inputCls}>
                {dompet.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nama}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </>
      )}

      <div className="grid grid-cols-2 gap-3 pt-1">
        <button type="button" onClick={onCancel} className="h-12 rounded-xl bg-gray-100 font-semibold">
          Tutup
        </button>
        <button
          type="button"
          onClick={() =>
            onConfirm(
              batal
                ? { batal: true, catatan }
                : {
                    batal: false,
                    tempatId: linked ? null : (picked?.id ?? null),
                    pengeluaran: Number(digits) > 0 && dompetId ? { jumlah: Number(digits), dompetId } : null,
                    penilaian: { nilai: terisi, catatan },
                  },
            )
          }
          className={`h-12 rounded-xl font-semibold text-white ${batal ? 'bg-del' : 'bg-done'}`}
        >
          Simpan
        </button>
      </div>
    </div>
  )
}
