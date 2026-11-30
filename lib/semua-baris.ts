/** Batas bawaan Supabase: satu permintaan paling banyak mengembalikan 1000 baris, sisanya hilang diam-diam. */
export const PER_AMBIL = 1000

type Hasil<T> = { data: T[] | null; error: { message: string } | null }

/**
 * Ambil semua baris, bertahap per 1000. `ambil` harus memanggil `.range(dari, sampai)` pada query
 * yang urutannya pasti (akhiri dengan `.order('id')`), supaya tidak ada baris yang terlewat atau dobel.
 */
export async function semuaBaris<T>(ambil: (dari: number, sampai: number) => PromiseLike<Hasil<T>>): Promise<Hasil<T>> {
  const data: T[] = []
  for (let dari = 0; ; dari += PER_AMBIL) {
    const res = await ambil(dari, dari + PER_AMBIL - 1)
    if (res.error) return { data: null, error: res.error }
    data.push(...(res.data ?? []))
    if ((res.data?.length ?? 0) < PER_AMBIL) return { data, error: null }
  }
}
