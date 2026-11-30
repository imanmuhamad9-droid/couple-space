'use client'

import { Star } from 'lucide-react'
import { useRef, type PointerEvent } from 'react'
import { warnaBintang } from '@/lib/nilai'

/**
 * Lima bintang: tekan salah satu, atau geser jari ke kanan/kiri. Tekan nilai yang sama sekali lagi untuk
 * mengosongkan. Bintang menyala berurutan dari kiri (gaya animasinya di globals.css).
 */
export function Bintang({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const mulai = useRef<{ x: number; geser: boolean } | null>(null)

  function nilaiDi(e: PointerEvent<HTMLDivElement>) {
    const kotak = e.currentTarget.getBoundingClientRect()
    return Math.min(5, Math.max(1, Math.ceil(((e.clientX - kotak.left) / kotak.width) * 5)))
  }

  return (
    <div className="flex items-center justify-between gap-2">
      <span className="min-w-0 text-sm">{label}</span>
      {/* Nilai baru dipasang saat jari digeser atau diangkat, bukan saat menyentuh: menggulung layar tidak mengubahnya. */}
      <div
        data-pilihan
        className="flex shrink-0 touch-pan-y select-none"
        style={{ color: warnaBintang(value) }}
        onPointerDown={(e) => {
          mulai.current = { x: e.clientX, geser: false }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const m = mulai.current
          if (!m || (!m.geser && Math.abs(e.clientX - m.x) < 6)) return
          m.geser = true
          const n = nilaiDi(e)
          if (n !== value) onChange(n)
        }}
        onPointerUp={(e) => {
          const m = mulai.current
          mulai.current = null
          if (!m || m.geser) return
          const n = nilaiDi(e)
          onChange(n === value ? 0 : n)
        }}
        onPointerCancel={() => (mulai.current = null)}
      >
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            // detail 0 = ditekan lewat keyboard; sentuhan dan mouse sudah ditangani di atas.
            onClick={(e) => e.detail === 0 && onChange(n === value ? 0 : n)}
            aria-label={`${label}: ${n} bintang`}
            aria-pressed={n === value}
            className="relative grid h-10 w-9 place-items-center"
          >
            {n <= value ? (
              <span className="relative">
                <Star size={24} className="bintang-nyala fill-current" style={{ animationDelay: `${(n - 1) * 90}ms` }} />
                <span aria-hidden="true" className="bintang-kilau" style={{ animationDelay: `${(n - 1) * 90 + 120}ms` }}>
                  ✦
                </span>
              </span>
            ) : (
              <Star size={24} className="text-gray-300" />
            )}
          </button>
        ))}
      </div>
    </div>
  )
}
