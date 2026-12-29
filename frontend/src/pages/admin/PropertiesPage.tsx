import { Link } from 'react-router'
import { AdminState, Card } from '../../components/AdminState'
import { ButtonLink } from '../../components/ButtonLink'
import { PageTitle } from '../../components/PageTitle'
import { UnitArt } from '../../components/UnitArt'
import { byName, unitWord, useProperties, type PropertySummary } from '../../lib/admin'

export function PropertiesPage() {
  const { data, error, refetch } = useProperties()
  if (!data) return <AdminState title="Properti" error={error} onRetry={() => void refetch()} />

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageTitle title="Properti" />
        <ButtonLink to="/admin/properti/baru">Tambah properti</ButtonLink>
      </div>
      <div className="mt-8">
        {data.length === 0 ? (
          <Card>
            <h2 className="text-xl font-semibold">Belum ada properti</h2>
            <p className="mt-2 max-w-[60ch] leading-relaxed text-muted">
              Mulai dengan menambahkan kos atau kontrakan. Setelah itu, isi kamar atau rumahnya beserta foto.
            </p>
          </Card>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {[...data].sort(byName).map((p) => (
              <li key={p.id}>
                <PropertyCard property={p} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}

function PropertyCard({ property: p }: { property: PropertySummary }) {
  return (
    <article className="relative flex h-full gap-4 rounded-card bg-white p-4">
      <UnitArt unit={{ cover_url: p.cover_url, name: p.name, property: p }} className="size-24 shrink-0 rounded-control" />
      <div className="min-w-0 py-1">
        <h2 className="font-semibold">
          <Link to={`/admin/properti/${p.id}`} className="after:absolute after:inset-0 after:rounded-card hover:text-sky-deep">
            {p.name}
          </Link>
        </h2>
        <p className="mt-1 text-sm text-muted">{p.city}</p>
        <p className="mt-2 text-sm">
          {p.unit_count === 0 ? `Belum ada ${unitWord(p.type)}` : `${p.occupied_count} dari ${p.unit_count} ${unitWord(p.type)} terisi`}
        </p>
        {!p.is_published && <p className="mt-1 text-sm font-semibold text-danger">Belum ditampilkan di website</p>}
      </div>
    </article>
  )
}
