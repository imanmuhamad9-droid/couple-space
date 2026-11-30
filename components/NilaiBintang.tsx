import { tulisNilai, warnaBintang } from '@/lib/nilai'

/** "★ 4,3" berwarna sesuai nilainya. Di kartu berwarna (`terang`) diberi latar putih supaya tetap terbaca. */
export function NilaiBintang({ nilai, terang }: { nilai: number; terang?: boolean }) {
  return (
    <span
      className={`ml-1 inline-block whitespace-nowrap text-xs font-bold ${terang ? 'rounded-full bg-white px-1.5' : ''}`}
      style={{ color: warnaBintang(nilai) }}
    >
      ★ {tulisNilai(nilai)}
    </span>
  )
}

/** Rincian per aspek: selalu 5 bintang, yang tidak terisi transparan. */
export function BarisAspek({ nilai }: { nilai: Record<string, number> }) {
  return Object.entries(nilai).map(([aspek, n]) => (
    <p key={aspek} className="flex justify-between gap-3">
      <span className="text-muted">{aspek}</span>
      <span style={{ color: warnaBintang(n) }} aria-label={`${n} dari 5 bintang`}>
        {'★'.repeat(n)}
        <span className="opacity-25">{'★'.repeat(Math.max(0, 5 - n))}</span>
      </span>
    </p>
  ))
}
