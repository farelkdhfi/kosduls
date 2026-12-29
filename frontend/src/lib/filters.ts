// Filter disimpan di alamat halaman, jadi hasil pencarian bisa dibagikan dan
// tombol kembali di browser tetap berfungsi.
export const typeOptions = [
  { value: '', label: 'Semua' },
  { value: 'kos', label: 'Kos' },
  { value: 'kontrakan', label: 'Kontrakan' },
]
export const policyOptions = [
  { value: '', label: 'Semua' },
  { value: 'putra', label: 'Putra' },
  { value: 'putri', label: 'Putri' },
  { value: 'campur', label: 'Campur' },
]
export const sortOptions = [
  { value: '', label: 'Terbaru' },
  { value: 'termurah', label: 'Harga terendah' },
  { value: 'termahal', label: 'Harga tertinggi' },
]

const apiSort: Record<string, string> = { termurah: 'price_asc', termahal: 'price_desc' }

export type Filters = {
  q: string
  tipe: string
  penghuni: string
  min: string
  maks: string
  fasilitas: string[]
  tersedia: boolean
  urut: string
  tampilan: 'daftar' | 'peta'
  hal: number
}

const known = (value: string | null, options: { value: string }[]) => (options.some((o) => o.value === value) ? value! : '')
const price = (value: string | null) => (value && /^[1-9]\d{0,8}$/.test(value) ? value : '')

/** Nilai yang tidak dikenal diabaikan, karena alamat bisa diketik sembarangan. */
export function readFilters(params: URLSearchParams): Filters {
  const page = Number(params.get('hal'))
  return {
    q: (params.get('q') ?? '').trim().slice(0, 100),
    tipe: known(params.get('tipe'), typeOptions),
    penghuni: known(params.get('penghuni'), policyOptions),
    min: price(params.get('min')),
    maks: price(params.get('maks')),
    fasilitas: (params.get('fasilitas') ?? '').split(',').filter((slug) => /^[a-z0-9-]+$/.test(slug)),
    tersedia: params.get('tersedia') === 'ya',
    urut: known(params.get('urut'), sortOptions),
    tampilan: params.get('tampilan') === 'peta' ? 'peta' : 'daftar',
    hal: Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1,
  }
}

export function writeFilters(f: Filters): URLSearchParams {
  const params = new URLSearchParams()
  const set = (key: string, value: string) => value && params.set(key, value)
  set('q', f.q)
  set('tipe', f.tipe)
  set('penghuni', f.penghuni)
  set('min', f.min)
  set('maks', f.maks)
  set('fasilitas', f.fasilitas.join(','))
  set('tersedia', f.tersedia ? 'ya' : '')
  set('urut', f.urut)
  set('tampilan', f.tampilan === 'peta' ? 'peta' : '')
  set('hal', f.hal > 1 ? String(f.hal) : '')
  return params
}

export function toApiQuery(f: Filters): string {
  const params = new URLSearchParams()
  const set = (key: string, value: string) => value && params.set(key, value)
  set('q', f.q)
  set('type', f.tipe)
  set('policy', f.penghuni)
  set('min_price', f.min)
  set('max_price', f.maks)
  set('facilities', f.fasilitas.join(','))
  set('available', f.tersedia ? 'true' : '')
  set('sort', apiSort[f.urut] ?? '')
  set('page', String(f.hal))
  set('per_page', f.tampilan === 'peta' ? '50' : '12')
  return params.toString()
}

/** Jumlah filter di panel yang sedang aktif. Kata kunci dan urutan tidak dihitung. */
export const countActive = (f: Filters) =>
  [f.tipe, f.penghuni, f.min, f.maks, f.tersedia].filter(Boolean).length + f.fasilitas.length
