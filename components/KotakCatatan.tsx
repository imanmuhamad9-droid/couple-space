'use client'

import { kapitalAwal } from '@/lib/format'
import { adaCatatan, ubahCatatan } from '@/lib/nilai'
import { Field, inputCls } from './ui'

const TEMPLAT = {
  tempat: ['Recommended', 'Oke', 'Enak', 'Nyaman', 'Bersih', 'Ramai', 'Sepi', 'Murah', 'Mahal', 'Pelayanan ramah', 'Parkir susah', 'Mau balik lagi', 'Kurang'],
  batal: ['Hujan', 'Macet', 'Sakit', 'Ada acara lain', 'Tempat tutup', 'DP hangus'],
}

/** Catatan bebas plus pilihan siap pakai: ditekan masuk ke catatan (dipisah koma), ditekan lagi dibuang. */
export function KotakCatatan({
  value,
  onChange,
  untuk = 'tempat',
}: {
  value: string
  onChange: (v: string) => void
  untuk?: keyof typeof TEMPLAT
}) {
  return (
    <div>
      <Field label="Catatan">
        <textarea
          rows={2}
          maxLength={500}
          value={value}
          onChange={(e) => onChange(kapitalAwal(e.target.value))}
          placeholder="Ketik sendiri atau pilih di bawah"
          className={`${inputCls.replace('h-11', 'min-h-16')} py-2`}
        />
      </Field>
      <div className="mt-2 flex flex-wrap gap-2">
        {TEMPLAT[untuk].map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => onChange(ubahCatatan(value, t))}
            aria-pressed={adaCatatan(value, t)}
            className={`rounded-full px-3 py-1.5 text-sm ${adaCatatan(value, t) ? 'bg-upload text-white' : 'bg-gray-100 text-muted'}`}
          >
            {t}
          </button>
        ))}
      </div>
    </div>
  )
}
