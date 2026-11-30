'use client'

import { Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { bayarCicilan, saveBucket, saveItem } from '@/app/actions/cicilan'
import { calcMonthly, JENIS, perkiraan, PRESET, type Aturan, type Bucket, type Item, type Jenis, type Status } from '@/lib/cicilan'
import { angka, formatBulan, geserBulan, kapitalAwal, rupiah } from '@/lib/format'
import type { Dompet } from '@/lib/types'
import { useFeedback } from './Feedback'
import { Chip, Field, inputCls, PickerField, SubmitButton } from './ui'

const digit = (s: string, maks = 14) => s.replace(/\D/g, '').slice(0, maks)
/** Persen boleh pakai koma atau titik. */
const persen = (s: string) => Number(s.replace(',', '.') || 0)
const teksPersen = (n: number) => String(n).replace('.', ',')
const isi = (n: number) => (n ? String(n) : '')

function Nominal({ label, value, onChange, required }: { label: string; value: string; onChange: (v: string) => void; required?: boolean }) {
  return (
    <Field label={label}>
      <input
        required={required}
        inputMode="numeric"
        autoComplete="off"
        value={value ? angka(Number(value)) : ''}
        onChange={(e) => onChange(digit(e.target.value))}
        placeholder="0"
        className={inputCls}
      />
    </Field>
  )
}

function Teks({ label, value, onChange, ...p }: { label: string; value: string; onChange: (v: string) => void; required?: boolean; maxLength?: number; inputMode?: 'numeric' | 'decimal' }) {
  return (
    <Field label={label}>
      <input {...p} value={value} onChange={(e) => onChange(e.target.value)} className={inputCls} />
    </Field>
  )
}

function PilihBulan({ label, value, onChange, dari }: { label: string; value: string; onChange: (v: string) => void; dari: string }) {
  const daftar = Array.from({ length: 37 }, (_, i) => geserBulan(dari, i - 24))
  if (value && !daftar.includes(value)) daftar.unshift(value)
  return (
    <Field label={label}>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={inputCls}>
        {daftar.map((b) => (
          <option key={b} value={b}>
            {formatBulan(b)}
          </option>
        ))}
      </select>
    </Field>
  )
}

const lipatan = 'rounded-xl border border-line p-3 [&>summary]:cursor-pointer [&>summary]:text-sm [&>summary]:font-semibold'

export function BucketForm({
  initial,
  bulanIni,
  onDone,
  onAskDelete,
}: {
  initial: Bucket | null
  bulanIni: string
  onDone: () => void
  onAskDelete: () => void
}) {
  const { track } = useFeedback()
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState(initial?.name ?? '')
  const [kind, setKind] = useState<Jenis>(initial?.kind ?? 'cc')
  const [dueDay, setDueDay] = useState(initial ? String(initial.dueDay) : '')
  const [payNote, setPayNote] = useState(initial?.payNote ?? '')
  const [total, setTotal] = useState(isi(initial?.statementTotal ?? 0))
  const [bulan, setBulan] = useState(initial?.statementMonth ?? bulanIni)
  const [minBayar, setMinBayar] = useState(isi(initial?.minPayment ?? 0))
  const keTeks = (a: Aturan) => ({
    interestPct: teksPersen(a.interestPct),
    minPct: teksPersen(a.minPct),
    minFloor: isi(a.minFloor),
    minWithInstallments: a.minWithInstallments,
    lateFeePct: teksPersen(a.lateFeePct),
    lateFeeMin: isi(a.lateFeeMin),
    lateFeeMax: isi(a.lateFeeMax),
  })
  const [a, setA] = useState(() => keTeks(initial ?? PRESET[2].aturan))
  const ubah = (x: Partial<typeof a>) => setA((lama) => ({ ...lama, ...x }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const r = await track(
      saveBucket({
        id: initial?.id,
        name,
        kind,
        dueDay: Number(dueDay),
        payNote,
        statementMonth: bulan,
        statementTotal: Number(total || 0),
        minPayment: minBayar ? Number(minBayar) : null,
        interestPct: persen(a.interestPct),
        minPct: persen(a.minPct),
        minFloor: Number(a.minFloor || 0),
        minWithInstallments: a.minWithInstallments,
        lateFeePct: persen(a.lateFeePct),
        lateFeeMin: Number(a.lateFeeMin || 0),
        lateFeeMax: Number(a.lateFeeMax || 0),
      }),
      'Tersimpan',
    )
    setBusy(false)
    if (r.ok) onDone()
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Teks label="Nama" required maxLength={60} value={name} onChange={(v) => setName(kapitalAwal(v))} />
      <div className="flex flex-wrap gap-2">
        {(Object.keys(JENIS) as Jenis[]).map((k) => (
          <Chip key={k} active={kind === k} onClick={() => setKind(k)}>
            {JENIS[k]}
          </Chip>
        ))}
      </div>
      <Teks label="Tanggal jatuh tempo (1-31)" required inputMode="numeric" value={dueDay} onChange={(v) => setDueDay(digit(v, 2))} />
      <Teks label="Bayar ke mana" maxLength={200} value={payNote} onChange={setPayNote} />

      <details className={lipatan} open={!!initial?.statementTotal}>
        <summary>Isi dari tagihan bank</summary>
        <div className="mt-3 space-y-3">
          <Nominal label="Total tagihan (Rp)" value={total} onChange={setTotal} />
          <PilihBulan label="Bulan jatuh tempo" value={bulan} onChange={setBulan} dari={bulanIni} />
          <Nominal label="Bayar minimum (Rp)" value={minBayar} onChange={setMinBayar} />
        </div>
      </details>

      <details className={lipatan}>
        <summary>Bunga dan denda</summary>
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap gap-2">
            {PRESET.map((p) => (
              <Chip key={p.nama} active={JSON.stringify(a) === JSON.stringify(keTeks(p.aturan))} onClick={() => setA(keTeks(p.aturan))}>
                {p.nama}
              </Chip>
            ))}
          </div>
          <Teks label="Bunga per bulan (%)" inputMode="decimal" value={a.interestPct} onChange={(v) => ubah({ interestPct: v })} />
          <Teks label="Minimum (%)" inputMode="decimal" value={a.minPct} onChange={(v) => ubah({ minPct: v })} />
          <Nominal label="Minimum terendah (Rp)" value={a.minFloor} onChange={(v) => ubah({ minFloor: v })} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={a.minWithInstallments} onChange={(e) => ubah({ minWithInstallments: e.target.checked })} className="size-5 accent-upload" />
            Minimum = cicilan + persen sisa (gaya BCA)
          </label>
          <Teks label="Denda telat (%)" inputMode="decimal" value={a.lateFeePct} onChange={(v) => ubah({ lateFeePct: v })} />
          <Nominal label="Denda terendah (Rp)" value={a.lateFeeMin} onChange={(v) => ubah({ lateFeeMin: v })} />
          <Nominal label="Denda tertinggi (Rp)" value={a.lateFeeMax} onChange={(v) => ubah({ lateFeeMax: v })} />
        </div>
      </details>
      <SubmitButton busy={busy}>Simpan</SubmitButton>
      {initial && (
        <button type="button" onClick={onAskDelete} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-del/10 font-semibold text-del">
          <Trash2 size={17} /> Hapus
        </button>
      )}
    </form>
  )
}

export function ItemForm({ groupId, initial, bulanIni, onDone }: { groupId: string; initial: Item | null; bulanIni: string; onDone: () => void }) {
  const { track } = useFeedback()
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState(initial?.name ?? '')
  const [harga, setHarga] = useState(isi(initial?.principal ?? 0))
  const [tenor, setTenor] = useState(initial ? String(initial.tenor) : '')
  const [rate, setRate] = useState(initial?.ratePct ? teksPersen(initial.ratePct) : '')
  const [mulai, setMulai] = useState(initial?.startMonth ?? bulanIni)
  const [note, setNote] = useState(initial?.note ?? '')
  // null = dihitung otomatis. Item lama tanpa harga dianggap diisi manual.
  const [manual, setManual] = useState<string | null>(
    initial && (!initial.principal || calcMonthly(initial.principal, initial.tenor, initial.ratePct) !== initial.monthlyAmount)
      ? String(initial.monthlyAmount)
      : null,
  )
  const perBulan = manual ?? isi(calcMonthly(Number(harga), Number(tenor), persen(rate)))

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const r = await track(
      saveItem({
        id: initial?.id,
        groupId,
        name,
        principal: Number(harga || 0),
        ratePct: persen(rate),
        tenor: Number(tenor),
        monthlyAmount: Number(perBulan || 0),
        startMonth: mulai,
        note,
      }),
      'Tersimpan',
    )
    setBusy(false)
    if (r.ok) onDone()
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Teks label="Cicilan apa" required maxLength={60} value={name} onChange={(v) => setName(kapitalAwal(v))} />
      <Nominal label="Harga (Rp)" value={harga} onChange={setHarga} />
      <Teks label="Berapa bulan" required inputMode="numeric" value={tenor} onChange={(v) => setTenor(digit(v, 3))} />
      <div>
        <Nominal label="Per bulan (Rp)" required value={perBulan} onChange={setManual} />
        {manual !== null && (
          <button type="button" onClick={() => setManual(null)} className="mt-1 text-xs font-semibold text-upload">
            Hitung otomatis
          </button>
        )}
      </div>
      <details className={lipatan}>
        <summary>Bunga, bulan mulai, catatan</summary>
        <div className="mt-3 space-y-3">
          <Teks label="Bunga flat per bulan (%)" inputMode="decimal" value={rate} onChange={setRate} />
          <PilihBulan label="Mulai bulan" value={mulai} onChange={setMulai} dari={bulanIni} />
          <Teks label="Catatan" maxLength={100} value={note} onChange={setNote} />
        </div>
      </details>
      <SubmitButton busy={busy}>Simpan</SubmitButton>
    </form>
  )
}

export function BayarForm({
  bucket,
  items,
  status,
  dompet,
  today,
  onDone,
}: {
  bucket: Bucket
  items: Item[]
  status: Status
  dompet: Dompet[]
  today: string
  onDone: () => void
}) {
  const { track } = useFeedback()
  const [busy, setBusy] = useState(false)
  const [jumlah, setJumlah] = useState(String(status.remaining))
  const [tanggal, setTanggal] = useState(today)
  const [catat, setCatat] = useState(dompet.length > 0)
  const [dompetId, setDompetId] = useState(dompet[0]?.id ?? '')
  const depan = perkiraan(bucket, items, status, Number(jumlah || 0))
  // Minimum yang masih kurang setelah pembayaran sebelumnya.
  const minimum = Math.max(0, status.minimum - status.paid)
  const pilihan: [string, number][] = [
    ['Lunas', status.remaining],
    ['Setengah', Math.round(status.remaining / 2)],
    ...(minimum ? ([[`Minimum ${rupiah(minimum)}`, minimum]] as [string, number][]) : []),
  ]

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const r = await track(
      bayarCicilan({
        groupId: bucket.id,
        month: status.bulan,
        amount: Number(jumlah || 0),
        paidOn: tanggal,
        dompetId: catat ? dompetId : null,
      }),
      'Pembayaran tercatat',
    )
    setBusy(false)
    if (r.ok) onDone()
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-sm text-muted">
        Sisa {formatBulan(status.bulan)}: <b className="text-ink">{rupiah(status.remaining)}</b>
      </p>
      <Nominal label="Jumlah bayar (Rp)" required value={jumlah} onChange={setJumlah} />
      <div className="flex flex-wrap gap-2">
        {pilihan.map(([label, n]) => (
          <Chip key={label} active={Number(jumlah) === n} onClick={() => setJumlah(String(n))}>
            {label}
          </Chip>
        ))}
      </div>
      <p className="rounded-xl bg-gray-100 p-3 text-sm">
        Perkiraan tagihan {formatBulan(depan.bulan)}: <b>{rupiah(depan.total)}</b>
      </p>
      <PickerField label="Tanggal bayar" type="date" required value={tanggal} onChange={setTanggal} />
      {dompet.length > 0 && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={catat} onChange={(e) => setCatat(e.target.checked)} className="size-5 accent-upload" />
          Catat sebagai pengeluaran di Uang
        </label>
      )}
      {catat && (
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
      <SubmitButton busy={busy}>Simpan</SubmitButton>
    </form>
  )
}
