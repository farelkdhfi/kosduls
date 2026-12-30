import { Eye, EyeOff, Plus } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router'
import { AdminState, BackLink, Card } from '../../components/AdminState'
import { ButtonLink } from '../../components/ButtonLink'
import { ConfirmButton } from '../../components/ConfirmButton'
import { FormError } from '../../components/form'
import { Spinner } from '../../components/Loading'
import { PageTitle } from '../../components/PageTitle'
import { PhotoManager } from '../../components/PhotoManager'
import { StatusBadge } from '../../components/StatusBadge'
import { UnitArt } from '../../components/UnitArt'
import { byName, unitWord, useProperty, usePublish, useRemove, type AdminProperty } from '../../lib/admin'
import { formatRupiah, policyLabel } from '../../lib/catalog'

export function PropertyPage() {
  const { propertyId = '' } = useParams()
  const navigate = useNavigate()
  const { data: property, error, refetch } = useProperty(propertyId)
  const remove = useRemove('Properti sudah dihapus')
  if (!property) {
    return (
      <>
        <BackLink to="/admin/unit">Kamar dan rumah</BackLink>
        <AdminState title="Data dan foto" error={error} onRetry={() => void refetch()} />
      </>
    )
  }
  const word = unitWord(property.type)
  const base = `/admin/properti/${property.id}`

  return (
    <div className="max-w-4xl">
      <BackLink to="/admin/unit">Kamar dan rumah</BackLink>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageTitle title={property.name}>
          {policyLabel[property.occupant_policy]}. {property.address}, {property.city}
        </PageTitle>
        <ButtonLink to={`${base}/ubah`} variant="light">
          Ubah data
        </ButtonLink>
      </div>

      <div className="mt-8 grid gap-6">
        <Visibility property={property} />
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-xl font-semibold">Daftar {word}</h2>
            <ButtonLink to={`${base}/unit/baru`} variant={property.units.length === 0 ? 'primary' : 'quiet'}>
              <Plus className="size-4" aria-hidden="true" />
              Tambah {word}
            </ButtonLink>
          </div>
          {property.units.length === 0 ? (
            <p className="mt-4 leading-relaxed text-muted">
              Belum ada {word}. Tambahkan yang pertama beserta harga dan fasilitasnya.
            </p>
          ) : (
            <ul className="mt-4 -mb-3 divide-y divide-line">
              {[...property.units].sort(byName).map((unit) => (
                <li key={unit.id} className="relative flex items-center gap-3 py-3 sm:gap-4">
                  <UnitArt unit={{ name: unit.name, cover_url: unit.photos[0]?.url ?? null, property }} className="h-12 w-16 shrink-0 rounded-lg sm:h-14 sm:w-20" />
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

        {property.units.length === 0 && (
          <div>
            <ConfirmButton
              label="Hapus properti"
              title={`Hapus ${property.name}?`}
              text="Data dan fotonya hilang permanen."
              action="Hapus properti"
              pending={remove.isPending}
              error={remove.error}
              onConfirm={() => remove.mutate(`/admin/properties/${property.id}`, { onSuccess: () => navigate('/admin/unit', { replace: true }) })}
            />
          </div>
        )}
      </div>
    </div>
  )
}

/** Tampil atau tidaknya di website bisa diubah langsung, tanpa membuka formulir. */
function Visibility({ property: p }: { property: AdminProperty }) {
  const publish = usePublish(p)
  const shown = p.is_published
  const Icon = shown ? Eye : EyeOff
  return (
    <div className={`rounded-card p-5 sm:px-6 ${shown ? 'bg-white' : 'bg-sky-soft'}`}>
      <div className="flex flex-wrap items-center gap-4">
        <Icon className="size-6 shrink-0 text-sky-deep" aria-hidden="true" />
        <p className="min-w-0 flex-1 basis-56 leading-relaxed">
          <span className="block font-semibold">{shown ? 'Tampil di website' : 'Belum tampil di website'}</span>
          <span className="text-sm text-muted">{shown ? 'Pengunjung bisa melihatnya dan mengajukan survei.' : 'Hanya kamu yang bisa melihatnya sekarang.'}</span>
        </p>
        <button
          type="button"
          disabled={publish.isPending}
          onClick={() => publish.mutate(!shown)}
          className={`inline-flex min-h-11 items-center gap-2 rounded-control px-5 text-sm font-semibold transition-colors disabled:opacity-60 ${shown ? 'bg-surface hover:bg-line' : 'bg-ink text-white hover:bg-ink/85'}`}
        >
          {publish.isPending && <Spinner />}
          {shown ? 'Sembunyikan' : 'Tampilkan sekarang'}
        </button>
      </div>
      <div className="mt-4 empty:hidden">
        <FormError error={publish.error} />
      </div>
    </div>
  )
}
