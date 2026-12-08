import { GantianView } from '@/components/GantianView'
import { dompetGantian, listDompet, listGantian } from '@/lib/data'
import { todayJakarta } from '@/lib/format'
import { ambilPeran } from '@/lib/peran'
import { konfigurasi } from '@/lib/sesi'

export const dynamic = 'force-dynamic'

export default async function GantianPage() {
  const tamu = (await ambilPeran()) === 'tamu'
  const today = todayJakarta()

  // Tamu hanya melihat catatan dari sudut pandangnya: tanpa dompet dan tanpa pengaturan.
  if (tamu) {
    const { siap, nama, items } = await listGantian('tamu')
    return <GantianView tamu siap={siap} nama={nama} items={items} dompet={[]} asal={{}} today={today} />
  }

  const [data, dompet, asal] = await Promise.all([listGantian(), listDompet(), dompetGantian()])
  const { token } = konfigurasi()
  return (
    <GantianView
      {...data}
      dompet={asal ? dompet : []}
      asal={asal ?? {}}
      today={today}
      bagikan={{ path: token ? `/g/${token}` : null, namaPemilik: data.namaPemilik, dompetId: data.dompetTamu, dompet }}
    />
  )
}
