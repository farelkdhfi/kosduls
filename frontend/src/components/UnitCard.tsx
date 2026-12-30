import { Link } from 'react-router'
import { formatRupiah, policyLabel, type Unit } from '../lib/catalog'
import { StatusBadge } from './StatusBadge'
import { UnitArt } from './UnitArt'

function UnitCard({ unit }: { unit: Unit }) {
  const shown = unit.facilities.slice(0, 3).map((f) => f.name)
  const rest = unit.facilities.length - shown.length

  return (
    <article className="group relative flex flex-col">
      <div className="relative overflow-hidden rounded-card">
        <UnitArt unit={unit} className={`aspect-[4/3] w-full ${unit.status === 'tersedia' ? '' : 'opacity-55 grayscale'}`} />
        <div className="absolute top-3 left-3">
          <StatusBadge status={unit.status} />
        </div>
      </div>
      <h3 className="mt-4 text-lg font-semibold">
        {/* Seluruh kartu bisa diklik, tapi pembaca layar hanya membaca satu tautan. */}
        <Link to={`/hunian/${unit.slug}`} className="after:absolute after:inset-0 after:rounded-card group-hover:text-sky-deep">
          {unit.name}, {unit.property.name}
        </Link>
      </h3>
      <p className="mt-1 text-sm text-muted">
        {unit.category && `${unit.category}. `}
        {policyLabel[unit.property.occupant_policy]} di {unit.property.city}
      </p>
      <p className="mt-3 font-semibold">
        {formatRupiah(unit.monthly_price)} <span className="font-normal text-muted">per bulan</span>
      </p>
      {shown.length > 0 && (
        <p className="mt-1 text-sm text-muted">
          {shown.join(', ')}
          {rest > 0 && ` dan ${rest} lainnya`}
        </p>
      )}
    </article>
  )
}

export function UnitGrid({ units, dimmed = false }: { units: Unit[]; dimmed?: boolean }) {
  return (
    <ul className={`grid gap-x-6 gap-y-10 transition-opacity sm:grid-cols-2 xl:grid-cols-3 ${dimmed ? 'opacity-50' : ''}`}>
      {units.map((unit) => (
        <li key={unit.slug}>
          <UnitCard unit={unit} />
        </li>
      ))}
    </ul>
  )
}

export function UnitGridSkeleton() {
  return (
    <div role="status" aria-label="Memuat hunian" className="grid gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="animate-pulse motion-reduce:animate-none">
          <div className="aspect-[4/3] rounded-card bg-surface" />
          <div className="mt-4 h-5 w-3/4 rounded bg-surface" />
          <div className="mt-3 h-4 w-1/2 rounded bg-surface" />
        </div>
      ))}
    </div>
  )
}
