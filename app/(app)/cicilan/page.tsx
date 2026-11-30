import { CicilanView } from '@/components/CicilanView'
import { listCicilan, listDompet } from '@/lib/data'
import { todayJakarta } from '@/lib/format'

export const dynamic = 'force-dynamic'

export default async function CicilanPage() {
  const [data, dompet] = await Promise.all([listCicilan(), listDompet()])
  return <CicilanView {...data} dompet={dompet} today={todayJakarta()} />
}
