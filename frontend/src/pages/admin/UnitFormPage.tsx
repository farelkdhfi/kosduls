import { useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { AdminState, BackLink, Card } from '../../components/AdminState'
import { ButtonLink } from '../../components/ButtonLink'
import { ConfirmButton } from '../../components/ConfirmButton'
import { EditForm } from '../../components/EditForm'
import { CheckField, MoneyField, TextArea, TextField } from '../../components/form'
import { PageTitle } from '../../components/PageTitle'
import { PhotoManager } from '../../components/PhotoManager'
import { StatusBadge } from '../../components/StatusBadge'
import { unitWord, useProperty, useRemove, useSaveUnit, useUnitsOverview, type AdminProperty, type AdminUnit, type UnitInput } from '../../lib/admin'
import { fieldErrors } from '../../lib/api'
import { formatRupiah, useFacilities, type Facility } from '../../lib/catalog'
import { formatDate } from '../../lib/dates'
import { readNumber } from '../../lib/numbers'

/** Isian yang biasanya sama antara satu kamar dan kamar berikutnya. */
type Template = Pick<UnitInput, 'category' | 'monthly_price' | 'size_m2' | 'facilities'>

export function UnitFormPage() {
  const { propertyId = '', unitId } = useParams()
  const { data: property, error, refetch } = useProperty(propertyId)
  const facilities = useFacilities()
  const [round, setRound] = useState<{ number: number; template?: Template }>({ number: 1 })
  const unit = property?.units.find((u) => String(u.id) === unitId)

  // Tanpa daftar fasilitas, menyimpan akan menghapus semua pilihan lama. Jadi ditunggu dulu.
  if (!property || !facilities.data) {
    return (
      <AdminState
        title="Data hunian"
        error={error ?? facilities.error}
        shape="form"
        onRetry={() => {
          void refetch()
          void facilities.refetch()
        }}
      />
    )
  }
  if (unitId && !unit) {
    return (
      <>
        <BackLink to={`/admin/properti/${property.id}`}>{property.name}</BackLink>
        <PageTitle title="Hunian tidak ditemukan">Mungkin sudah dihapus. Lihat daftar terbaru di halaman propertinya.</PageTitle>
      </>
    )
  }

  const word = unitWord(property.type)
  if (!unit) {
    return (
      <div className="max-w-3xl">
        <BackLink to={`/admin/properti/${property.id}`}>{property.name}</BackLink>
        <PageTitle title={`Tambah ${word}`}>
          {round.template ? `Harga dan fasilitasnya disamakan dengan ${word} sebelumnya. Ganti kalau berbeda.` : `Untuk ${property.name}. Fotonya bisa ditambahkan setelah disimpan.`}
        </PageTitle>
        <div className="mt-8">
          <UnitForm key={round.number} property={property} facilities={facilities.data} template={round.template} onAgain={(template) => setRound({ number: round.number + 1, template })} />
        </div>
      </div>
    )
  }
  return <UnitDetail key={unit.id} property={property} unit={unit} facilities={facilities.data} />
}

function UnitDetail({ property, unit, facilities }: { property: AdminProperty; unit: AdminUnit; facilities: Facility[] }) {
  const navigate = useNavigate()
  const justAdded = (useLocation().state as { added?: boolean } | null)?.added
  const remove = useRemove(`${unit.name} sudah dihapus`)
  const word = unitWord(property.type)
  const back = `/admin/properti/${property.id}`

  return (
    <div className="max-w-3xl">
      <BackLink to="/admin/unit">Kamar dan rumah</BackLink>
      <PageTitle title={`${unit.name}, ${property.name}`} />
      {justAdded && unit.photos.length === 0 && (
        <p role="status" className="mt-6 rounded-control bg-sky-soft px-4 py-3 font-medium text-sky-deep">
          {unit.name} sudah ditambahkan. Berikutnya, unggah fotonya di bawah ini.
        </p>
      )}
      <div className="mt-8 grid gap-6">
        <Occupant unit={unit} />
        <Card>
          <PhotoManager photos={unit.photos} path={`/admin/units/${unit.id}/photos`} hint={`Foto isi ${word} ini. Foto sampul tampil di hasil pencarian.`} />
        </Card>
        <UnitForm property={property} unit={unit} facilities={facilities} />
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
      </div>
    </div>
  )
}

/** Siapa yang menempati, atau langkah untuk mengisinya. */
function Occupant({ unit }: { unit: AdminUnit }) {
  const { data } = useUnitsOverview()
  const overview = data?.find((u) => u.id === unit.id)
  const o = overview?.occupant
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <div className="min-w-0 flex-1 basis-56">
          <StatusBadge status={overview?.status ?? unit.status} />
          <p className="mt-3 text-lg font-semibold">{o ? o.name : unit.status === 'perbaikan' ? 'Sedang diperbaiki' : unit.status === 'terisi' ? 'Memuat penghuni...' : 'Belum ada penghuni'}</p>
          {o && (
            <p className="mt-0.5 text-sm leading-relaxed text-muted">
              Sejak {formatDate(o.start_date)}
              {o.next_due && `, jatuh tempo berikutnya ${formatDate(o.next_due)}`}
              {o.arrears > 0 && <span className="block font-semibold text-danger">Menunggak {formatRupiah(o.arrears)}</span>}
            </p>
          )}
        </div>
        {o ? (
          <ButtonLink to={`/admin/penyewa/${o.tenant_id}`} variant="quiet">
            Buka data penyewa
          </ButtonLink>
        ) : (
          unit.status === 'tersedia' && (
            <ButtonLink to="/admin/penyewa/baru" state={{ unitId: unit.id }}>
              Isi penyewa
            </ButtonLink>
          )
        )}
      </div>
    </Card>
  )
}

type FormProps = { property: AdminProperty; unit?: AdminUnit; facilities: Facility[]; template?: Template; onAgain?: (template: Template) => void }

function UnitForm({ property, unit, facilities, template, onAgain }: FormProps) {
  const navigate = useNavigate()
  const units = useUnitsOverview()
  const save = useSaveUnit(String(property.id), unit && String(unit.id))
  const categories = [...new Set(units.data?.map((u) => u.category).filter(Boolean))].sort()
  const word = unitWord(property.type)
  const errors = fieldErrors(save.error)
  const start = unit ? { ...unit, facilities: unit.facilities.map((f) => f.slug) } : template

  function submit(form: FormData, saved: () => void, button: string) {
    const input: UnitInput = {
      name: String(form.get('name')),
      category: String(form.get('category')).trim(),
      description: String(form.get('description')),
      monthly_price: readNumber(form.get('monthly_price')) ?? 0,
      size_m2: readNumber(form.get('size_m2')),
      under_maintenance: form.has('under_maintenance'),
      facilities: form.getAll('facilities').map(String),
    }
    save.mutate(input, {
      onSuccess: ({ id }) => {
        saved()
        if (unit) return
        if (button === 'lagi') {
          window.scrollTo(0, 0)
          onAgain?.(input)
        } else void navigate(`/admin/properti/${property.id}/unit/${id}`, { replace: true, state: { added: true } })
      },
    })
  }

  return (
    <EditForm isNew={!unit} action="Simpan" secondAction={unit ? undefined : 'Simpan, tambah lagi'} pending={save.isPending} error={save.error} onSave={submit}>
      <Card>
        <div className="grid gap-7">
          <h2 className="text-xl font-semibold">Harga dan fasilitas</h2>
          <TextField
            label={`Nama ${word}`}
            name="name"
            defaultValue={unit?.name}
            maxLength={60}
            autoComplete="off"
            hint={property.type === 'kos' ? 'Misalnya Kamar 3 atau C05.' : 'Misalnya Rumah 1 atau K01.'}
            error={errors.name}
          />
          <div className="grid gap-7 sm:grid-cols-2">
            <MoneyField label="Harga per bulan (Rp)" name="monthly_price" defaultValue={start?.monthly_price} error={errors.monthly_price} />
            <TextField label="Luas (m²)" name="size_m2" inputMode="numeric" defaultValue={start?.size_m2 ?? ''} maxLength={5} hint="Boleh dikosongkan." error={errors.size_m2} />
          </div>
          <TextField
            label="Jenis unit (boleh kosong)"
            name="category"
            list="jenis-unit"
            defaultValue={start?.category}
            maxLength={40}
            autoComplete="off"
            hint="Tulis bebas untuk mengelompokkan, misalnya Bangunan luar atau Dua kamar tidur."
            error={errors.category}
          />
          <datalist id="jenis-unit">
            {categories.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <fieldset>
            <legend className="mb-3 font-semibold">Fasilitas</legend>
            <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
              {facilities.map((f) => (
                <label key={f.slug} className="flex min-h-11 cursor-pointer items-center gap-3">
                  <input type="checkbox" name="facilities" value={f.slug} defaultChecked={start?.facilities.includes(f.slug)} className="size-5 cursor-pointer accent-ink" />
                  {f.name}
                </label>
              ))}
            </div>
            {errors.facilities && <p className="mt-2 text-sm font-medium text-danger">{errors.facilities}</p>}
          </fieldset>
          <TextArea label="Keterangan (boleh kosong)" name="description" defaultValue={unit?.description} maxLength={2000} error={errors.description} />
          <CheckField label="Sedang diperbaiki" name="under_maintenance" defaultChecked={unit?.under_maintenance} hint="Tetap tampil di website, tapi ditandai belum bisa ditempati." />
        </div>
      </Card>
    </EditForm>
  )
}
