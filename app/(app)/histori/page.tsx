import { KegiatanList } from '@/components/KegiatanList'
import { bulanHistori, listKegiatan, listTempatRingkas } from '@/lib/data'
import { todayJakarta } from '@/lib/format'

export const dynamic = 'force-dynamic'

export default async function HistoriPage({ searchParams }: { searchParams: Promise<{ bulan?: string | string[] }> }) {
  const [{ bulan }, ada] = await Promise.all([searchParams, bulanHistori()])
  const today = todayJakarta()
  // Bawaan: bulan terbaru yang ada isinya. "semua" = tanpa saringan.
  const aktif =
    bulan === 'semua'
      ? null
      : typeof bulan === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(bulan)
        ? bulan
        : (ada[0] ?? today.slice(0, 7))
  const [items, tempat] = await Promise.all([listKegiatan('terlaksana', aktif ?? undefined), listTempatRingkas()])
  return <KegiatanList mode="histori" items={items} today={today} tempat={tempat} bulan={{ aktif, ada }} />
}
