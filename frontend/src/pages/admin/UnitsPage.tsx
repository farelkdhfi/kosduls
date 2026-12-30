import { Link, useSearchParams } from 'react-router'
import { AdminState, Card } from '../../components/AdminState'
import { ButtonLink } from '../../components/ButtonLink'
import { ChoiceGroup } from '../../components/ChoiceGroup'
import { PageTitle } from '../../components/PageTitle'
import { SearchBox } from '../../components/SearchBox'
import { StatusBadge } from '../../components/StatusBadge'
import { byName, useUnitsOverview, type Occupancy, type UnitOverview } from '../../lib/admin'
import { formatRupiah, typeLabel } from '../../lib/catalog'
import { formatDate } from '../../lib/dates'

const types = [{ value: '', label: 'Kos dan kontrakan' }, ...Object.entries(typeLabel).map(([value, label]) => ({ value, label }))]
const statuses: { value: Occupancy | ''; label: string }[] = [
  { value: '', label: 'Semua status' },
  { value: 'terisi', label: 'Terisi' },
  { value: 'gratis', label: 'Gratis' },
  { value: 'tersedia', label: 'Kosong' },
  { value: 'perbaikan', label: 'Diperbaiki' },
]

export function UnitsPage() {
  const [params, setParams] = useSearchParams()
  const { data, error, refetch } = useUnitsOverview()
  if (!data) return <AdminState title="Data unit" error={error} onRetry={() => void refetch()} />

  const type = types.find((t) => t.value === params.get('jenis'))?.value ?? ''
  const status = statuses.find((s) => s.value === params.get('status'))?.value ?? ''
  const q = params.get('cari') ?? ''
  const go = (next: Record<string, string>) => setParams(Object.entries({ jenis: type, status, cari: q, ...next }).filter(([, v]) => v), { preventScrollReset: true })
  const matches = (u: UnitOverview) => [u.name, u.category, u.property_name, u.occupant?.name].join(' ').toLowerCase().includes(q.toLowerCase())
  const shown = data.filter((u) => (!type || u.property_type === type) && (!status || u.status === status) && matches(u))
  const properties = [...new Set(shown.map((u) => u.property_id))]
  const count = (wanted: Occupancy) => data.filter((u) => u.status === wanted).length

  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageTitle title="Data unit">
          {data.length} unit: {count('terisi')} terisi, {count('gratis')} gratis, {count('tersedia')} kosong
          {count('perbaikan') > 0 && `, ${count('perbaikan')} diperbaiki`}.
        </PageTitle>
        <ButtonLink to="/admin/properti">Kelola properti</ButtonLink>
      </div>
      <div className="mt-8 grid gap-4">
        <div className="flex flex-wrap gap-x-8 gap-y-4">
          <ChoiceGroup legend="Jenis" hideLegend name="jenis" value={type} options={types} onChange={(value) => go({ jenis: value })} />
          <ChoiceGroup legend="Status" hideLegend name="status" value={status} options={statuses} onChange={(value) => go({ status: value })} />
        </div>
        <SearchBox label="Cari unit, jenis unit, atau penyewa" value={q} onSearch={(cari) => go({ cari })} />
      </div>
      <div className="mt-6 grid gap-6">
        {shown.length === 0 && (
          <Card>
            <p className="text-muted">{data.length === 0 ? 'Belum ada unit. Tambahkan properti dulu, lalu isi kamar atau rumahnya.' : 'Tidak ada unit yang cocok dengan pilihan ini.'}</p>
          </Card>
        )}
        {properties.map((id) => (
          <PropertyUnits key={id} units={shown.filter((u) => u.property_id === id).sort(byName)} />
        ))}
      </div>
    </div>
  )
}

const wide = 'hidden lg:table-cell'
const link = 'rounded font-semibold underline-offset-4 hover:underline'

function PropertyUnits({ units }: { units: UnitOverview[] }) {
  const [{ property_id, property_name, property_type, is_published }] = units
  return (
    <section className="rounded-card bg-white p-5 sm:p-6 md:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-xl font-semibold">
          <Link to={`/admin/properti/${property_id}`} className={link}>
            {property_name}
          </Link>
        </h2>
        <p className="text-sm text-muted">
          {typeLabel[property_type]}
          {!is_published && ', belum tampil di website'}
        </p>
      </div>
      <table className="mt-4 w-full text-left text-sm">
        <thead className="text-muted">
          <tr className="border-b border-line">
            <th className="py-3 pr-3 font-medium">Unit</th>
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
    </section>
  )
}

function UnitRow({ unit: u }: { unit: UnitOverview }) {
  const o = u.occupant
  const due = o?.next_due ? formatDate(o.next_due) : '-'
  return (
    <tr>
      <th scope="row" className="py-4 pr-3 font-normal">
        <Link to={`/admin/properti/${u.property_id}/unit/${u.id}`} className={link}>
          {u.name}
        </Link>
        {u.category && <span className="mt-1 block text-muted">{u.category}</span>}
        <span className="mt-1 block text-muted lg:hidden">{formatRupiah(u.monthly_price)}</span>
      </th>
      <td className={`${wide} py-4 pr-4 text-right tabular-nums`}>{formatRupiah(u.monthly_price)}</td>
      <td className="py-4 pr-3">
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
          <Link to="/admin/penyewa/baru" state={{ unitId: u.id }} className="rounded font-semibold underline underline-offset-4">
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
