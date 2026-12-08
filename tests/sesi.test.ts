import { afterEach, describe, expect, it, vi } from 'vitest'
import { balik, nilai, saldoGantian, type Gantian } from '../lib/gantian'
import { nilaiCookie, peranDariCookie, samaWaktu } from '../lib/sesi'

function env(v: Record<string, string>) {
  vi.stubEnv('NODE_ENV', 'production')
  vi.stubEnv('APP_PASSWORD', v.pass ?? 'rahasia-pemilik')
  vi.stubEnv('SESSION_SECRET', v.secret ?? 'kunci-acak-1234567890')
  vi.stubEnv('GANTIAN_TOKEN', v.token ?? 'token-tamu-1234567890')
}

afterEach(() => vi.unstubAllEnvs())

describe('sesi', () => {
  it('cookie pemilik dan tamu valid', async () => {
    env({})
    expect(await peranDariCookie(await nilaiCookie('pemilik'))).toBe('pemilik')
    expect(await peranDariCookie(await nilaiCookie('tamu'))).toBe('tamu')
  })

  it('tanpa cookie atau cookie palsu ditolak di produksi', async () => {
    env({})
    expect(await peranDariCookie(undefined)).toBeNull()
    expect(await peranDariCookie('pemilik.abc')).toBeNull()
    expect(await peranDariCookie('admin.abc')).toBeNull()
  })

  it('cookie tamu tidak bisa dinaikkan jadi pemilik', async () => {
    env({})
    const tamu = await nilaiCookie('tamu')
    expect(await peranDariCookie(tamu.replace(/^tamu/, 'pemilik'))).toBeNull()
  })

  it('ganti token atau password mencabut sesi lama', async () => {
    env({})
    const tamu = await nilaiCookie('tamu')
    const pemilik = await nilaiCookie('pemilik')
    env({ token: 'token-baru-0987654321', pass: 'password-baru' })
    expect(await peranDariCookie(tamu)).toBeNull()
    expect(await peranDariCookie(pemilik)).toBeNull()
  })

  it('token tamu kosong atau pendek menonaktifkan sesi tamu', async () => {
    env({})
    const tamu = await nilaiCookie('tamu')
    env({ token: 'pendek' })
    expect(await peranDariCookie(tamu)).toBeNull()
  })

  it('tanpa APP_PASSWORD dan SESSION_SECRET produksi tertutup', async () => {
    env({})
    const pemilik = await nilaiCookie('pemilik')
    env({ pass: '', secret: '' })
    expect(await peranDariCookie(pemilik)).toBeNull()
  })

  it('samaWaktu', () => {
    expect(samaWaktu('abc', 'abc')).toBe(true)
    expect(samaWaktu('abc', 'abd')).toBe(false)
    expect(samaWaktu('abc', 'abcd')).toBe(false)
  })
})

describe('sudut pandang tamu', () => {
  const g: Gantian = {
    id: '1',
    tanggal: '2026-12-01',
    jenis: 'talang',
    pelaku: 'aku',
    jumlah: 100_000,
    bagi: true,
    keterangan: 'Makan',
    rincian: null,
  }

  it('balik dua kali = semula', () => {
    expect(balik(balik(g))).toEqual(g)
  })

  it('saldo tamu = kebalikan saldo pemilik', () => {
    const items = [g, { ...g, id: '2', pelaku: 'dia' as const, jumlah: 30_000, bagi: false }]
    expect(saldoGantian(items.map(balik))).toBe(-saldoGantian(items))
  })

  it('rincian ikut dibalik, berdua tetap', () => {
    const r = balik({
      ...g,
      bagi: false,
      rincian: [
        { nama: 'A', harga: 10_000, punya: 'aku' },
        { nama: 'B', harga: 20_000, punya: 'dia' },
        { nama: 'C', harga: 30_000, punya: 'berdua' },
      ],
    })
    expect(r.rincian?.map((b) => b.punya)).toEqual(['dia', 'aku', 'berdua'])
    expect(nilai(r)).toBeGreaterThan(0)
  })
})
