import { CicilanView } from '@/components/CicilanView'
import { rutinDari } from '@/lib/cicilan'
import { listCicilan, listDompet, listTransaksi } from '@/lib/data'
import { todayJakarta } from '@/lib/format'

export const dynamic = 'force-dynamic'

export default async function CicilanPage() {
  const [data, dompet, transaksi] = await Promise.all([listCicilan(), listDompet(), listTransaksi()])
  const today = todayJakarta()
  return <CicilanView {...data} dompet={dompet} rutin={rutinDari(transaksi, today.slice(0, 7))} today={today} />
}
