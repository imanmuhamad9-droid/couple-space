'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { must, run } from '@/lib/action'
import { porsiCicilan } from '@/lib/cicilan'
import { listCicilan } from '@/lib/data'
import { formatBulan, kapitalAwal, todayJakarta } from '@/lib/format'
import { admin } from '@/lib/supabase-admin'

const Bulan = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Bulan tidak valid')
const Rupiah = z.number().int('Nominal harus angka bulat').min(0).max(100_000_000_000_000)
const Persen = z.number('Persen tidak valid').min(0, 'Persen tidak valid').max(100, 'Persen maksimal 100')

const BucketInput = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, 'Isi namanya').max(60, 'Nama terlalu panjang').transform(kapitalAwal),
  kind: z.enum(['cc', 'paylater', 'kta', 'other']),
  dueDay: z.number().int('Tanggal 1 sampai 31').min(1, 'Tanggal 1 sampai 31').max(31, 'Tanggal 1 sampai 31'),
  payNote: z.string().trim().max(200),
  statementMonth: z.union([Bulan, z.literal('')]),
  statementTotal: Rupiah,
  minPayment: Rupiah.nullable(),
  interestPct: Persen,
  minPct: Persen,
  minFloor: Rupiah,
  minWithInstallments: z.boolean(),
  lateFeePct: Persen,
  lateFeeMin: Rupiah,
  lateFeeMax: Rupiah,
})

export async function saveBucket(input: z.input<typeof BucketInput>) {
  return run(async () => {
    const v = BucketInput.parse(input)
    const lembar = v.statementTotal > 0
    if (lembar && !v.statementMonth) throw new Error('Isi bulan jatuh tempo tagihannya')
    const row = {
      name: v.name,
      kind: v.kind,
      due_day: v.dueDay,
      pay_note: v.payNote || null,
      statement_month: lembar ? v.statementMonth : null,
      statement_total: lembar ? v.statementTotal : null,
      min_payment: lembar ? v.minPayment : null,
      interest_pct: v.interestPct,
      min_pct: v.minPct,
      min_floor: v.minFloor,
      min_with_installments: v.minWithInstallments,
      late_fee_pct: v.lateFeePct,
      late_fee_min: v.lateFeeMin,
      late_fee_max: v.lateFeeMax,
    }
    const t = admin().from('installment_groups')
    must(v.id ? await t.update(row).eq('id', v.id) : await t.insert(row))
    revalidatePath('/', 'layout')
  })
}

export async function deleteBucket(idRaw: string) {
  return run(async () => {
    must(await admin().from('installment_groups').delete().eq('id', z.uuid().parse(idRaw)))
    revalidatePath('/', 'layout')
  })
}

const ItemInput = z.object({
  id: z.uuid().optional(),
  groupId: z.uuid(),
  name: z.string().trim().min(1, 'Isi cicilan apa').max(60, 'Nama terlalu panjang').transform(kapitalAwal),
  principal: Rupiah,
  ratePct: Persen,
  tenor: z.number().int('Tenor harus angka bulat').min(1, 'Tenor 1 sampai 360 bulan').max(360, 'Tenor 1 sampai 360 bulan'),
  monthlyAmount: Rupiah.min(1, 'Isi nominal per bulan'),
  startMonth: Bulan,
  note: z.string().trim().max(100),
})

export async function saveItem(input: z.input<typeof ItemInput>) {
  return run(async () => {
    const v = ItemInput.parse(input)
    let track: string
    if (v.id) {
      const lama = must(await admin().from('installments').select('track_from').eq('id', v.id).maybeSingle())
      const t = lama.data?.track_from as string | null | undefined
      track = t && t > v.startMonth ? t : v.startMonth
    } else {
      const ini = todayJakarta().slice(0, 7)
      track = ini > v.startMonth ? ini : v.startMonth
    }
    const row = {
      group_id: v.groupId,
      name: v.name,
      principal: v.principal,
      rate_pct: v.ratePct,
      tenor: v.tenor,
      monthly_amount: v.monthlyAmount,
      start_month: v.startMonth,
      track_from: track,
      note: v.note || null,
    }
    const t = admin().from('installments')
    must(v.id ? await t.update(row).eq('id', v.id) : await t.insert(row))
    revalidatePath('/', 'layout')
  })
}

export async function deleteItem(idRaw: string) {
  return run(async () => {
    must(await admin().from('installments').delete().eq('id', z.uuid().parse(idRaw)))
    revalidatePath('/', 'layout')
  })
}

const BayarInput = z.object({
  groupId: z.uuid(),
  month: Bulan,
  amount: Rupiah.min(1, 'Isi jumlahnya'),
  paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal tidak valid'),
  /** null = tidak dicatat sebagai pengeluaran. */
  dompetId: z.uuid('Pilih dompet').nullable(),
})

export async function bayarCicilan(input: z.input<typeof BayarInput>) {
  return run(async () => {
    const v = BayarInput.parse(input)
    const data = await listCicilan()
    const bucket = data.buckets.find((b) => b.id === v.groupId)
    if (!bucket) throw new Error('Data tidak ditemukan. Muat ulang lalu coba lagi.')
    const porsi = porsiCicilan(
      bucket,
      data.items.filter((i) => i.groupId === v.groupId),
      data.bayar.filter((p) => p.groupId === v.groupId),
      v.month,
      v.amount,
    )
    must(
      await admin().rpc('bayar_cicilan', {
        p_group: v.groupId,
        p_month: v.month,
        p_amount: v.amount,
        p_porsi: porsi,
        p_paid_on: v.paidOn,
        p_dompet: v.dompetId,
        p_keterangan: `Cicilan ${bucket.name} ${formatBulan(v.month)}`,
      }),
    )
    revalidatePath('/', 'layout')
  })
}

export async function deleteBayar(idRaw: string) {
  return run(async () => {
    must(await admin().rpc('hapus_bayar_cicilan', { p_id: z.uuid().parse(idRaw) }))
    revalidatePath('/', 'layout')
  })
}
