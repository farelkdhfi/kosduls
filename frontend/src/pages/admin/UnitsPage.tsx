import { Plus } from 'lucide-react'
import { useCallback } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AdminState, Empty } from '../../components/AdminState'
import { ButtonLink } from '../../components/ButtonLink'
import { ChoiceGroup } from '../../components/ChoiceGroup'
import { PageTitle } from '../../components/PageTitle'
import { SearchBox } from '../../components/SearchBox'
import { StatusBadge } from '../../components/StatusBadge'
import { UnitArt } from '../../components/UnitArt'
import { byName, unitWord, useProperties, useUnitsOverview, type Occupancy, type PropertySummary, type UnitOverview } from '../../lib/admin'
import { formatRupiah, typeLabel } from '../../lib/catalog'
import { formatDate } from '../../lib/dates'

const types = [{ value: '', label: 'Kos dan kontrakan' }, ...Object.entries(typeLabel).map(([value, label]) => ({ value, label }))]
const statuses: { value: Occupancy; label: string }[] = [
  { value: 'terisi', label: 'Terisi' },
  { value: 'tersedia', label: 'Kosong' },
  { value: 'gratis', label: 'Gratis' },
  { value: 'perbaikan', label: 'Diperbaiki' },
]

export function UnitsPage() {
  const [params, setParams] = useSearchParams()
  const units = useUnitsOverview()
  const properties = useProperties()
  const go = useCallback(
    (next: Record<string, string>, replace = false) => setParams((now) => new URLSearchParams(Object.entries({ ...Object.fromEntries(now), ...next }).filter(([, v]) => v)), { replace, preventScrollReset: true }),
    [setParams],
  )
  const search = useCallback((cari: string) => go({ cari }, true), [go])

  if (!units.data || !properties.data) {
    return (
      <AdminState
        title="Kamar dan rumah"
        error={units.error ?? properties.error}
        onRetry={() => {
          void units.refetch()
          void properties.refetch()
        }}
      />
    )
  }

  const data = units.data
  const type = types.find((t) => t.value === params.get('jenis'))?.value ?? ''
  const status = statuses.find((s) => s.value === params.get('status'))?.value ?? ''
  const q = params.get('cari') ?? ''
  const ofType = data.filter((u) => !type || u.property_type === type)
  const matches = (u: UnitOverview) => [u.name, u.category, u.property_name, u.occupant?.name].join(' ').toLowerCase().includes(q.toLowerCase())
  const shown = ofType.filter((u) => (!status || u.status === status) && matches(u))
  const filtered = Boolean(status || q)
  const count = (wanted: Occupancy) => ofType.filter((u) => u.status === wanted).length
  const statusOptions = [
    { value: '', label: `Semua (${ofType.length})` },
    ...statuses.filter((s) => count(s.value) > 0 || s.value === status).map((s) => ({ value: s.value, label: `${s.label} (${count(s.value)})` })),
  ]
  // Properti yang belum punya isi tetap tampil, supaya jelas langkah berikutnya.
  const sections = [...properties.data]
    .sort(byName)
    .filter((p) => !type || p.type === type)
    .map((property) => ({ property, rows: shown.filter((u) => u.property_id === property.id).sort(byName) }))
    .filter(({ rows }) => rows.length > 0 || !filtered)

  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageTitle title="Kamar dan rumah">Semua tempat yang disewakan, siapa penghuninya, dan kapan jatuh temponya.</PageTitle>
        <ButtonLink to="/admin/properti/baru" variant={properties.data.length === 0 ? 'primary' : 'light'}>
          <Plus className="size-4" aria-hidden="true" />
          Tambah kos atau kontrakan
        </ButtonLink>
      </div>
      {properties.data.length === 0 ? (
        <div className="mt-8">
          <Empty title="Mulai dari kos atau kontrakan pertama" action={<ButtonLink to="/admin/properti/baru">Tambah kos atau kontrakan</ButtonLink>}>
            Isi nama dan alamatnya dulu. Setelah itu, tambahkan kamar atau rumahnya satu per satu.
          </Empty>
        </div>
      ) : (
        <>
          <div className="mt-8 grid gap-4">
            <SearchBox label="Cari kamar, jenis unit, atau penyewa" value={q} onSearch={search} />
            <div className="flex flex-wrap gap-x-8 gap-y-4">
              <ChoiceGroup legend="Status" hideLegend name="status" value={status} options={statusOptions} onChange={(value) => go({ status: value })} />
              {new Set(properties.data.map((p) => p.type)).size > 1 && <ChoiceGroup legend="Jenis" hideLegend name="jenis" value={type} options={types} onChange={(value) => go({ jenis: value })} />}
            </div>
          </div>
          <div className="mt-6 grid gap-6">
            {sections.length === 0 && <Empty title="Tidak ada yang cocok">Coba ganti pilihan atau kata pencariannya.</Empty>}
            {sections.map(({ property, rows }) => (
              <PropertySection key={property.id} property={property} units={rows} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

const wide = 'hidden lg:table-cell'
const link = 'rounded font-semibold underline-offset-4 hover:underline'

function PropertySection({ property: p, units }: { property: PropertySummary; units: UnitOverview[] }) {
  const word = unitWord(p.type)
  const base = `/admin/properti/${p.id}`
  return (
    <section className="rounded-card bg-white p-5 sm:p-6 md:p-8">
      <div className="flex flex-wrap items-center gap-4">
        <UnitArt unit={{ cover_url: p.cover_url, name: p.name, property: p }} className="size-16 shrink-0 rounded-control" />
        <div className="min-w-0 flex-1 basis-44">
          <h2 className="text-xl font-semibold">{p.name}</h2>
          <p className="mt-0.5 text-sm text-muted">
            {typeLabel[p.type]}, {p.unit_count === 0 ? `belum ada ${word}` : `${p.occupied_count} dari ${p.unit_count} ${word} terisi`}
          </p>
          {!p.is_published && <p className="mt-0.5 text-sm font-semibold text-danger">Belum tampil di website</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink to={base} variant="quiet">
            Data dan foto
          </ButtonLink>
          <ButtonLink to={`${base}/unit/baru`} variant={p.unit_count === 0 ? 'primary' : 'quiet'}>
            <Plus className="size-4" aria-hidden="true" />
            Tambah {word}
          </ButtonLink>
        </div>
      </div>
      {units.length > 0 && (
        <table className="mt-5 w-full text-left text-sm">
          <thead className="text-muted">
            <tr className="border-b border-line">
              <th className="py-3 pr-3 font-medium">Nama</th>
              <th className={`${wide} py-3 pr-4 text-right font-medium`}>Harga per bulan</th>
              <th className="py-3 pr-3 font-medium">Status</th>
              <th className="py-3 font-medium lg:pr-4">Penyewa</th>
              <th className={`${wide} py-3 pr-4 font-medium`}>Jatuh tempo berikutnya</th>
              <th className={`${wide} py-3 text-right font-medium`}>Tunggakan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line align-top">
            {units.map((u) => (
              <UnitRow key={u.id} unit={u} />
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

function UnitRow({ unit: u }: { unit: UnitOverview }) {
  const o = u.occupant
  const due = o?.next_due ? formatDate(o.next_due) : '-'
  return (
    <tr>
      <th scope="row" className="py-4 pr-2 font-normal sm:pr-3">
        <Link to={`/admin/properti/${u.property_id}/unit/${u.id}`} className={`${link} text-base`}>
          {u.name}
        </Link>
        {u.category && <span className="mt-1 block text-muted">{u.category}</span>}
        <span className="mt-1 block text-muted lg:hidden">{formatRupiah(u.monthly_price)}</span>
      </th>
      <td className={`${wide} py-4 pr-4 text-right tabular-nums`}>{formatRupiah(u.monthly_price)}</td>
      <td className="py-4 pr-2 sm:pr-3">
        <StatusBadge status={u.status} />
      </td>
      <td className="py-4 lg:pr-4">
        {o ? (
          <>
            <Link to={`/admin/penyewa/${o.tenant_id}`} className={link}>
              {o.name}
            </Link>
            {o.monthly_rent > 0 && o.monthly_rent !== u.monthly_price && <span className="mt-1 block text-muted">Sewa {formatRupiah(o.monthly_rent)}</span>}
            {o.next_due && <span className="mt-1 block text-muted lg:hidden">Tempo {due}</span>}
            {o.arrears > 0 && <span className="mt-1 block font-semibold text-danger lg:hidden">Menunggak {formatRupiah(o.arrears)}</span>}
          </>
        ) : u.status === 'tersedia' ? (
          <Link to="/admin/penyewa/baru" state={{ unitId: u.id }} className="-my-2 inline-flex min-h-11 items-center rounded-control bg-sky-soft px-3 font-semibold text-sky-deep transition-colors hover:bg-sky">
            Isi penyewa
          </Link>
        ) : (
          '-'
        )}
      </td>
      <td className={`${wide} py-4 pr-4`}>{due}</td>
      <td className={`${wide} py-4 text-right tabular-nums ${o?.arrears ? 'font-semibold text-danger' : ''}`}>{o?.arrears ? formatRupiah(o.arrears) : '-'}</td>
    </tr>
  )
}
