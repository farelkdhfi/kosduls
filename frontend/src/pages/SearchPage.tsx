import { List, Map as MapIcon, Search, SlidersHorizontal } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { useSearchParams } from 'react-router'
import { FilterPanel } from '../components/FilterPanel'
import { ActionButton, Notice } from '../components/Notice'
import { PageTitle } from '../components/PageTitle'
import { UnitGrid, UnitGridSkeleton } from '../components/UnitCard'
import { ApiError } from '../lib/api'
import { useUnits, type Unit } from '../lib/catalog'
import { countActive, readFilters, sortOptions, toApiQuery, writeFilters, type Filters } from '../lib/filters'

const UnitMap = lazy(() => import('../components/UnitMap'))

const titles: Record<string, string> = { kos: 'Cari kos', kontrakan: 'Cari kontrakan' }

export function SearchPage() {
  const [params, setParams] = useSearchParams()
  const [panelOpen, setPanelOpen] = useState(false)
  const filters = readFilters(params)
  const active = countActive(filters)
  const { data, error, isPending, isPlaceholderData, refetch } = useUnits(toApiQuery(filters))

  // Mengubah filter selalu kembali ke halaman 1, tanpa menggulung layar ke atas.
  const change = (next: Partial<Filters>) => setParams(writeFilters({ ...filters, hal: 1, ...next }), { preventScrollReset: true })
  const reset = () => setParams(writeFilters({ ...readFilters(new URLSearchParams()), tampilan: filters.tampilan }), { preventScrollReset: true })

  return (
    <div className="shell pt-8 md:pt-10">
      <PageTitle title={titles[filters.tipe] ?? 'Cari hunian'} />

      <form
        role="search"
        className="mt-8 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          change({ q: String(new FormData(e.currentTarget).get('q')).trim() })
        }}
      >
        <label className="flex flex-1 items-center gap-3 rounded-control bg-surface px-4 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-sky-deep">
          <Search className="size-5 shrink-0 text-muted" aria-hidden="true" />
          <span className="sr-only">Nama, alamat, atau kota</span>
          <input
            key={filters.q}
            name="q"
            type="search"
            defaultValue={filters.q}
            maxLength={100}
            placeholder="Nama, alamat, atau kota"
            className="min-h-13 w-full min-w-0 bg-transparent outline-none placeholder:text-muted"
          />
        </label>
        <button type="submit" className="rounded-control bg-ink px-5 font-semibold text-white transition-colors hover:bg-ink/85 sm:px-7">
          Cari
        </button>
      </form>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[15rem_1fr] lg:gap-12">
        <aside aria-label="Filter">
          <button
            type="button"
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-control border border-line font-semibold lg:hidden"
            aria-expanded={panelOpen}
            aria-controls="panel-filter"
            onClick={() => setPanelOpen(!panelOpen)}
          >
            <SlidersHorizontal className="size-5" aria-hidden="true" />
            {active ? `Filter (${active} aktif)` : 'Filter'}
          </button>
          <div id="panel-filter" className={`${panelOpen ? 'block' : 'hidden'} pt-6 lg:block lg:pt-0`}>
            <FilterPanel filters={filters} onChange={change} />
            {active > 0 && (
              <button type="button" onClick={reset} className="mt-6 rounded py-2 text-sm font-semibold underline underline-offset-4">
                Hapus semua filter
              </button>
            )}
          </div>
        </aside>

        <section aria-label="Hasil pencarian" className="min-w-0">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <p role="status" className="font-semibold">
              {data && !error && `${data.meta.total} hunian`}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-sm">
                <span className="sr-only">Urutkan</span>
                <select
                  value={filters.urut}
                  onChange={(e) => change({ urut: e.target.value })}
                  className="min-h-10 cursor-pointer rounded-control border border-line bg-white px-3 font-medium"
                >
                  {sortOptions.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => change({ tampilan: filters.tampilan === 'peta' ? 'daftar' : 'peta' })}
                className="flex min-h-10 items-center gap-2 rounded-control border border-line px-3.5 text-sm font-medium transition-colors hover:border-ink"
              >
                {filters.tampilan === 'peta' ? <List className="size-4" aria-hidden="true" /> : <MapIcon className="size-4" aria-hidden="true" />}
                {filters.tampilan === 'peta' ? 'Lihat daftar' : 'Lihat peta'}
              </button>
            </div>
          </div>

          {error ? (
            <SearchError error={error} onRetry={() => void refetch()} onReset={reset} />
          ) : isPending ? (
            <UnitGridSkeleton />
          ) : data.data.length === 0 ? (
            data.meta.total > 0 ? (
              <Notice title="Halaman ini kosong" text={`Ada ${data.meta.total} hunian yang cocok, tapi tidak sampai halaman ${filters.hal}.`}>
                <ActionButton onClick={() => change({})}>Ke halaman pertama</ActionButton>
              </Notice>
            ) : (
              <Notice title="Belum ada yang cocok" text="Coba longgarkan harga, kurangi fasilitas, atau cari dengan kata lain.">
                <ActionButton onClick={reset}>Hapus semua filter</ActionButton>
              </Notice>
            )
          ) : (
            <>
              {filters.tampilan === 'peta' ? <MapResults units={data.data} /> : <UnitGrid units={data.data} dimmed={isPlaceholderData} />}
              <Pagination
                page={filters.hal}
                pages={Math.ceil(data.meta.total / data.meta.per_page)}
                onChange={(hal) => setParams(writeFilters({ ...filters, hal }))}
              />
            </>
          )}
        </section>
      </div>
    </div>
  )
}

function MapResults({ units }: { units: Unit[] }) {
  const missing = units.filter((u) => u.property.latitude === null).length
  if (missing === units.length) {
    return <Notice title="Lokasinya belum ada di peta" text="Buka tampilan daftar untuk melihat alamat setiap hunian." />
  }
  return (
    <>
      <Suspense fallback={<div className="h-[32rem] rounded-card bg-surface" />}>
        <UnitMap units={units} className="h-[32rem] rounded-card" />
      </Suspense>
      {missing > 0 && <p className="mt-3 text-sm text-muted">{missing} hunian belum punya titik lokasi. Lihat di tampilan daftar.</p>}
    </>
  )
}

function SearchError({ error, onRetry, onReset }: { error: Error; onRetry: () => void; onReset: () => void }) {
  if (error instanceof ApiError && error.status === 422) {
    return (
      <Notice title="Filternya perlu diperbaiki" text={Object.values(error.fields).join(' ') || error.message}>
        <ActionButton onClick={onReset}>Hapus semua filter</ActionButton>
      </Notice>
    )
  }
  return (
    <Notice title="Daftar hunian gagal dimuat" text={error.message}>
      <ActionButton onClick={onRetry}>Coba lagi</ActionButton>
    </Notice>
  )
}

function Pagination({ page, pages, onChange }: { page: number; pages: number; onChange: (page: number) => void }) {
  if (pages <= 1) return null
  const button = 'min-h-11 rounded-control border border-line px-5 text-sm font-semibold transition-colors enabled:hover:border-ink disabled:opacity-40'
  return (
    <nav aria-label="Halaman hasil" className="mt-12 flex items-center justify-between gap-4">
      <button type="button" className={button} disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Sebelumnya
      </button>
      <span className="text-sm text-muted">
        Halaman {page} dari {pages}
      </span>
      <button type="button" className={button} disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Berikutnya
      </button>
    </nav>
  )
}
