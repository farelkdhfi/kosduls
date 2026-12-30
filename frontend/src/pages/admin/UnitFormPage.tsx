import { useLocation, useNavigate, useParams } from 'react-router'
import { AdminState, BackLink, Card } from '../../components/AdminState'
import { ConfirmButton } from '../../components/ConfirmButton'
import { CheckField, FormError, MoneyField, SubmitButton, TextArea, TextField } from '../../components/form'
import { PageTitle } from '../../components/PageTitle'
import { PhotoManager } from '../../components/PhotoManager'
import { unitWord, useProperty, useRemove, useSaveUnit, useUnitsOverview, type AdminProperty, type AdminUnit } from '../../lib/admin'
import { fieldErrors } from '../../lib/api'
import { useFacilities } from '../../lib/catalog'
import { readNumber } from '../../lib/numbers'

export function UnitFormPage() {
  const { propertyId = '', unitId } = useParams()
  const { data: property, error, refetch } = useProperty(propertyId)
  const unit = property?.units.find((u) => String(u.id) === unitId)

  if (!property) return <AdminState title="Data hunian" error={error} onRetry={() => void refetch()} />
  if (unitId && !unit) {
    return (
      <>
        <BackLink to={`/admin/properti/${property.id}`}>{property.name}</BackLink>
        <PageTitle title="Hunian tidak ditemukan">Mungkin sudah dihapus. Lihat daftar terbaru di halaman propertinya.</PageTitle>
      </>
    )
  }
  return <UnitForm key={unitId ?? 'baru'} property={property} unit={unit} />
}

function UnitForm({ property, unit }: { property: AdminProperty; unit?: AdminUnit }) {
  const navigate = useNavigate()
  const location = useLocation()
  const facilities = useFacilities()
  const units = useUnitsOverview()
  const categories = [...new Set(units.data?.map((u) => u.category).filter(Boolean))].sort()
  const save = useSaveUnit(String(property.id), unit && String(unit.id))
  const remove = useRemove()
  const word = unitWord(property.type)
  const back = `/admin/properti/${property.id}`
  const errors = fieldErrors(save.error)
  const justAdded = (location.state as { added?: boolean } | null)?.added && !save.isSuccess

  return (
    <div className="max-w-3xl">
      <BackLink to={back}>{property.name}</BackLink>
      <PageTitle title={unit ? unit.name : `Tambah ${word}`} />
      {(justAdded || save.isSuccess) && (
        <p role="status" className="mt-6 rounded-control bg-sky-soft px-4 py-3 font-medium text-sky-deep">
          {justAdded ? 'Sudah ditambahkan. Sekarang unggah fotonya.' : 'Perubahan sudah disimpan.'}
        </p>
      )}

      <div className="mt-8 grid gap-6">
        {unit && (
          <Card>
            <PhotoManager photos={unit.photos} path={`/admin/units/${unit.id}/photos`} hint={`Foto isi ${word} ini. Foto sampul tampil di hasil pencarian.`} />
          </Card>
        )}
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            const form = new FormData(e.currentTarget)
            save.mutate(
              {
                name: String(form.get('name')),
                category: String(form.get('category')).trim(),
                description: String(form.get('description')),
                monthly_price: readNumber(form.get('monthly_price')) ?? 0,
                size_m2: readNumber(form.get('size_m2')),
                under_maintenance: form.has('under_maintenance'),
                facilities: form.getAll('facilities').map(String),
              },
              { onSuccess: ({ id }) => !unit && navigate(`${back}/unit/${id}`, { replace: true, state: { added: true } }) },
            )
          }}
        >
          <Card>
            <div className="grid gap-7">
              <TextField
                label={`Nama ${word}`}
                name="name"
                defaultValue={unit?.name}
                maxLength={60}
                autoComplete="off"
                hint={property.type === 'kos' ? 'Misalnya Kamar 3 atau C05.' : 'Misalnya Rumah 1 atau K01.'}
                error={errors.name}
              />
              <TextField
                label="Jenis unit (boleh kosong)"
                name="category"
                list="jenis-unit"
                defaultValue={unit?.category}
                maxLength={40}
                autoComplete="off"
                hint="Tulis bebas untuk mengelompokkan unit, misalnya Bangunan luar atau Dua kamar tidur."
                error={errors.category}
              />
              <datalist id="jenis-unit">
                {categories.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
              <div className="grid gap-7 sm:grid-cols-2">
                <MoneyField label="Harga per bulan (Rp)" name="monthly_price" defaultValue={unit?.monthly_price} error={errors.monthly_price} />
                <TextField label="Luas (m²)" name="size_m2" inputMode="numeric" defaultValue={unit?.size_m2 ?? ''} maxLength={5} hint="Boleh dikosongkan." error={errors.size_m2} />
              </div>
              <TextArea label="Keterangan" name="description" defaultValue={unit?.description} maxLength={2000} error={errors.description} />
              <fieldset>
                <legend className="mb-3 font-semibold">Fasilitas</legend>
                {facilities.data ? (
                  <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                    {facilities.data.map((f) => (
                      <label key={f.slug} className="flex cursor-pointer items-center gap-3">
                        <input
                          type="checkbox"
                          name="facilities"
                          value={f.slug}
                          defaultChecked={unit?.facilities.some((x) => x.slug === f.slug)}
                          className="size-5 cursor-pointer accent-ink"
                        />
                        {f.name}
                      </label>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted">{facilities.error ? 'Daftar fasilitas gagal dimuat. Muat ulang halaman ini.' : 'Memuat fasilitas...'}</p>
                )}
                {errors.facilities && <p className="mt-2 text-sm font-medium text-danger">{errors.facilities}</p>}
              </fieldset>
              <CheckField
                label="Sedang diperbaiki"
                name="under_maintenance"
                defaultChecked={unit?.under_maintenance}
                hint="Tetap tampil di website, tapi ditandai belum bisa ditempati."
              />
              <FormError error={save.error} />
              {/* Tanpa daftar fasilitas, menyimpan akan menghapus semua pilihan lama. */}
              <SubmitButton pending={save.isPending || !facilities.data}>{unit ? 'Simpan perubahan' : `Tambah ${word}`}</SubmitButton>
            </div>
          </Card>
        </form>
        {unit && (
          <div>
            <ConfirmButton
              label={`Hapus ${word}`}
              title={`Hapus ${unit.name}?`}
              text="Data dan fotonya hilang permanen. Yang pernah disewa tidak bisa dihapus, supaya riwayatnya tetap ada."
              action={`Hapus ${word}`}
              pending={remove.isPending}
              error={remove.error}
              onConfirm={() => remove.mutate(`/admin/units/${unit.id}`, { onSuccess: () => navigate(back, { replace: true }) })}
            />
          </div>
        )}
      </div>
    </div>
  )
}
