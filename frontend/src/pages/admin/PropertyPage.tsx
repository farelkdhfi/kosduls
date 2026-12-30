import { Link, useNavigate, useParams } from 'react-router'
import { AdminState, BackLink, Card } from '../../components/AdminState'
import { ButtonLink } from '../../components/ButtonLink'
import { ConfirmButton } from '../../components/ConfirmButton'
import { PageTitle } from '../../components/PageTitle'
import { PhotoManager } from '../../components/PhotoManager'
import { StatusBadge } from '../../components/StatusBadge'
import { UnitArt } from '../../components/UnitArt'
import { byName, unitWord, useProperty, useRemove } from '../../lib/admin'
import { formatRupiah, policyLabel } from '../../lib/catalog'

export function PropertyPage() {
  const { propertyId = '' } = useParams()
  const navigate = useNavigate()
  const { data: property, error, refetch } = useProperty(propertyId)
  const remove = useRemove()
  if (!property) {
    return (
      <>
        <BackLink to="/admin/properti">Properti</BackLink>
        <AdminState title="Properti" error={error} onRetry={() => void refetch()} />
      </>
    )
  }
  const word = unitWord(property.type)
  const base = `/admin/properti/${property.id}`

  return (
    <div className="max-w-5xl">
      <BackLink to="/admin/properti">Properti</BackLink>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageTitle title={property.name}>
          {policyLabel[property.occupant_policy]}. {property.address}, {property.city}
        </PageTitle>
        <ButtonLink to={`${base}/ubah`}>Ubah data</ButtonLink>
      </div>
      {!property.is_published && (
        <p className="mt-6 rounded-control bg-sky-soft px-4 py-3 text-sm font-medium text-sky-deep">
          Properti ini belum tampil di website. Kalau sudah siap, buka Ubah data lalu centang "Tampilkan di website".
        </p>
      )}

      <div className="mt-8 grid gap-6">
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-xl font-semibold">Daftar {word}</h2>
            <ButtonLink to={`${base}/unit/baru`} variant="quiet">
              Tambah {word}
            </ButtonLink>
          </div>
          {property.units.length === 0 ? (
            <p className="mt-4 text-muted">Belum ada {word}. Tambahkan yang pertama beserta harga dan fasilitasnya.</p>
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {[...property.units].sort(byName).map((unit) => (
                <li key={unit.id} className="relative flex flex-wrap items-center gap-x-4 gap-y-2 py-4">
                  <UnitArt unit={{ name: unit.name, cover_url: unit.photos[0]?.url ?? null, property }} className="h-14 w-20 shrink-0 rounded-lg" />
                  <div className="min-w-0 flex-1">
                    <Link to={`${base}/unit/${unit.id}`} className="font-semibold after:absolute after:inset-0 after:rounded-control hover:text-sky-deep">
                      {unit.name}
                    </Link>
                    <p className="text-sm text-muted">
                      {unit.category && `${unit.category}, `}
                      {formatRupiah(unit.monthly_price)} per bulan
                    </p>
                  </div>
                  <StatusBadge status={unit.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <PhotoManager
            photos={property.photos}
            path={`/admin/properties/${property.id}/photos`}
            hint={`Tampak depan dan area bersama. Foto ini juga dipakai untuk ${word} yang belum punya foto sendiri.`}
          />
        </Card>

        <div>
          <ConfirmButton
            label="Hapus properti"
            title={`Hapus ${property.name}?`}
            text="Data dan fotonya hilang permanen. Properti yang masih punya kamar atau rumah tidak bisa dihapus."
            action="Hapus properti"
            pending={remove.isPending}
            error={remove.error}
            onConfirm={() => remove.mutate(`/admin/properties/${property.id}`, { onSuccess: () => navigate('/admin/properti', { replace: true }) })}
          />
        </div>
      </div>
    </div>
  )
}
