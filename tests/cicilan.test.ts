import { describe, expect, it } from 'vitest'
import {
  calcMonthly,
  jatuhTempo,
  perkiraan,
  PRESET,
  porsiCicilan,
  rencanaBulan,
  rutinDari,
  statusBucket,
  type Bayar,
  type Bucket,
  type Item,
} from '../lib/cicilan'
import type { Transaksi } from '../lib/types'

const bucket: Bucket = {
  ...PRESET[0].aturan,
  id: 'g',
  name: 'BCA',
  kind: 'cc',
  dueDay: 10,
  statementMonth: '2026-12',
  statementTotal: 482_456,
  minPayment: 317_132,
  payNote: null,
}
const item: Item = {
  id: 'i',
  groupId: 'g',
  name: 'HP',
  principal: 0,
  ratePct: 0,
  tenor: 12,
  monthlyAmount: 308_431,
  startMonth: '2026-12',
  trackFrom: '2026-12',
  note: null,
}
const bayar = (amount: number, porsi = amount): Bayar => ({
  id: 'p',
  groupId: 'g',
  month: '2026-12',
  amount,
  porsiCicilan: porsi,
  paidOn: '2026-12-01',
})
const kira = (amount: number) => perkiraan(bucket, [item], statusBucket(bucket, [item], [], '2026-12'), amount)

describe('cicilan', () => {
  it('cicilan bunga flat', () => expect(calcMonthly(1_200_000, 12, 1)).toBe(112_000))

  it('bayar sebesar minimum: kena bunga, tanpa denda', () =>
    expect(kira(317_132)).toMatchObject({ sisa: 165_324, bunga: 2_893, denda: 0, total: 476_648 }))

  it('bayar di bawah minimum: kena denda', () =>
    expect(kira(100_000)).toMatchObject({ sisa: 382_456, bunga: 6_693, denda: 4_825, total: 702_405 }))

  it('jatuh tempo dibatasi hari terakhir bulan', () => expect(jatuhTempo('2027-02', 31)).toBe('2027-02-28'))

  it('bayar penuh lembar tagihan tidak memotong cicilan bulan depan', () => {
    const porsi = porsiCicilan(bucket, [item], [], '2026-12', 482_456)
    expect(porsi).toBe(308_431)
    expect(rencanaBulan([item], [bayar(482_456, porsi)], '2027-01').payable).toBe(308_431)
  })

  it('belum dibayar terbawa ke bulan berikutnya', () =>
    expect(rencanaBulan([item], [bayar(100_000)], '2027-01')).toEqual({ carry: 208_431, due: 308_431, payable: 516_862 }))

  it('rutin dari Kewajiban: per nama, nilai bulan terakhir, tanpa yang dari menu Cicilan', () => {
    const t = (tanggal: string, keterangan: string, jumlah: number, lain: Partial<Transaksi> = {}) =>
      ({ tanggal, keterangan, jumlah, jenis: 'keluar', kewajiban: true, ...lain }) as Transaksi
    const data = [
      t('2026-11-01', 'Kontrakan', 1_500_000),
      t('2026-10-01', 'kontrakan', 1_400_000),
      t('2026-10-05', 'Ortu', 300_000),
      t('2026-10-20', 'Ortu', 200_000),
      t('2026-09-01', 'Lama', 9),
      t('2026-11-02', 'Cicilan BCA', 9, { dariCicilan: true }),
      t('2026-11-03', 'Jajan', 9, { kewajiban: false }),
    ]
    expect(rutinDari(data, '2026-11').map((r) => [r.nama, r.jumlah, r.sudah])).toEqual([
      ['Kontrakan', 1_500_000, true],
      ['Ortu', 500_000, false],
    ])
  })
})
