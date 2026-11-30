import { KegiatanList } from '@/components/KegiatanList'
import { listKegiatan, listTempatRingkas, rentangHistori } from '@/lib/data'
import { todayJakarta } from '@/lib/format'

export const dynamic = 'force-dynamic'

export default async function HistoriPage({ searchParams }: { searchParams: Promise<{ bulan?: string | string[] }> }) {
  const [{ bulan }, rentang] = await Promise.all([searchParams, rentangHistori()])
  const today = todayJakarta()
  const { awal, akhir } = rentang ?? { awal: today.slice(0, 7), akhir: today.slice(0, 7) }
  // Bawaan: bulan terbaru yang ada isinya. "semua" = tanpa saringan.
  const aktif =
    bulan === 'semua' ? null : typeof bulan === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(bulan) ? bulan : akhir
  const [items, tempat] = await Promise.all([listKegiatan('terlaksana', aktif ?? undefined), listTempatRingkas()])
  return <KegiatanList mode="histori" items={items} today={today} tempat={tempat} bulan={{ aktif, awal, akhir }} />
}
