import { TabBar } from '@/components/TabBar'
import { ambilPeran } from '@/lib/peran'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Tamu (link Gantian) hanya punya satu menu, jadi tanpa bilah menu.
  const tamu = (await ambilPeran()) === 'tamu'
  return (
    <div className={`mx-auto min-h-dvh max-w-[430px] ${tamu ? 'pb-24' : 'pb-[calc(150px+env(safe-area-inset-bottom))]'}`}>
      {children}
      {!tamu && <TabBar />}
    </div>
  )
}
