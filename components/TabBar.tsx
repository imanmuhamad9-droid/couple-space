'use client'

import { CalendarDays, Database, History, Wallet } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

const TABS = [
  { href: '/rencana', label: 'Rencana', Icon: CalendarDays },
  { href: '/histori', label: 'Histori', Icon: History },
  { href: '/database', label: 'Database', Icon: Database },
  { href: '/uang', label: 'Uang', Icon: Wallet },
]

export function TabBar() {
  const path = usePathname()
  const aktif = TABS.findIndex(({ href }) => path.startsWith(href))
  return (
    <nav
      aria-label="Menu utama"
      className="fixed inset-x-0 bottom-0 z-30 mx-auto grid max-w-[430px] grid-cols-4 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      {/* Lampu sorot: satu elemen selebar satu tab, digeser ke tab aktif. */}
      <span
        aria-hidden
        className={`pointer-events-none absolute left-0 top-0 h-full w-1/4 transition-[translate,opacity] duration-500 ease-[cubic-bezier(0.34,1.3,0.64,1)] motion-reduce:transition-none ${aktif < 0 ? 'opacity-0' : ''}`}
        style={{ translate: `${Math.max(aktif, 0) * 100}% 0` }}
      >
        <span className="absolute inset-x-1/4 -top-px h-[3px] rounded-b-full bg-upload shadow-[0_0_12px_2px] shadow-upload/60" />
        <span className="absolute inset-x-2 top-0 h-full bg-gradient-to-b from-upload/25 to-transparent [clip-path:polygon(28%_0,72%_0,100%_100%,0_100%)]" />
      </span>
      {TABS.map(({ href, label, Icon }) => {
        const active = path.startsWith(href)
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={`relative flex flex-col items-center gap-0.5 py-2.5 text-xs font-medium transition-colors duration-300 ${active ? 'text-upload' : 'text-muted'}`}
          >
            <Icon size={22} strokeWidth={active ? 2.4 : 2} />
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
