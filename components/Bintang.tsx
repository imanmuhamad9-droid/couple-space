import { Star } from 'lucide-react'

/** Lima bintang. Tekan bintang yang sama sekali lagi untuk mengosongkan. */
export function Bintang({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="min-w-0 text-sm">{label}</span>
      <span className="flex shrink-0">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n === value ? 0 : n)}
            aria-label={`${label}: ${n} bintang`}
            aria-pressed={n === value}
            className="grid size-9 place-items-center"
          >
            <Star size={22} className={n <= value ? 'fill-amber-400 text-amber-400' : 'text-gray-300'} />
          </button>
        ))}
      </span>
    </div>
  )
}
