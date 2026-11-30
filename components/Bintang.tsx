import { Star } from 'lucide-react'

/** Lima bintang. Tekan bintang yang sama sekali lagi untuk mengosongkan. */
export function Bintang({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <div className="py-1.5">
      <p className="text-sm font-medium">{label}</p>
      <div className="mt-1 flex justify-between px-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n === value ? 0 : n)}
            aria-label={`${label}: ${n} bintang`}
            aria-pressed={n === value}
            className="grid size-11 place-items-center rounded-full active:bg-gray-100"
          >
            <Star size={30} className={n <= value ? 'fill-amber-400 text-amber-400' : 'text-gray-300'} />
          </button>
        ))}
      </div>
    </div>
  )
}
