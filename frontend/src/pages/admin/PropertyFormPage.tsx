import { lazy, Suspense, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { AdminState, BackLink, Card } from '../../components/AdminState'
import { ChoiceGroup } from '../../components/ChoiceGroup'
import { CheckField, FormError, SubmitButton, TextArea, TextField } from '../../components/form'
import type { Point } from '../../components/LocationPicker'
import { PageTitle } from '../../components/PageTitle'
import { useProperty, useSaveProperty, type AdminProperty } from '../../lib/admin'
import { fieldErrors } from '../../lib/api'
import { policyOptions, typeOptions } from '../../lib/filters'

const LocationPicker = lazy(() => import('../../components/LocationPicker'))
const withoutAll = (options: typeof typeOptions) => options.filter((o) => o.value)

export function PropertyFormPage() {
  const { propertyId } = useParams()
  return propertyId ? <EditProperty id={propertyId} /> : <PropertyForm />
}

function EditProperty({ id }: { id: string }) {
  const { data, error, refetch } = useProperty(id)
  if (!data) return <AdminState title="Ubah properti" error={error} onRetry={() => void refetch()} />
  return <PropertyForm property={data} />
}

function PropertyForm({ property }: { property?: AdminProperty }) {
  const navigate = useNavigate()
  const save = useSaveProperty(property && String(property.id))
  const [type, setType] = useState<string>(property?.type ?? 'kos')
  const [policy, setPolicy] = useState<string>(property?.occupant_policy ?? 'campur')
  const [point, setPoint] = useState<Point | null>(
    property && property.latitude !== null && property.longitude !== null ? { latitude: property.latitude, longitude: property.longitude } : null,
  )
  const errors = fieldErrors(save.error)

  return (
    <div className="max-w-3xl">
      <BackLink to={property ? `/admin/properti/${property.id}` : '/admin/properti'}>{property?.name ?? 'Properti'}</BackLink>
      <PageTitle title={property ? 'Ubah properti' : 'Tambah properti'} />
      <form
        noValidate
        className="mt-8"
        onSubmit={(e) => {
          e.preventDefault()
          const form = new FormData(e.currentTarget)
          const text = (key: string) => String(form.get(key))
          save.mutate(
            {
              type: type as AdminProperty['type'],
              occupant_policy: policy as AdminProperty['occupant_policy'],
              name: text('name'),
              description: text('description'),
              address: text('address'),
              city: text('city'),
              rules: text('rules').split('\n'),
              is_published: form.has('is_published'),
              latitude: point?.latitude ?? null,
              longitude: point?.longitude ?? null,
            },
            { onSuccess: ({ id }) => navigate(`/admin/properti/${id}`) },
          )
        }}
      >
        <Card>
          <div className="grid gap-7">
            <ChoiceGroup legend="Tipe" name="type" value={type} options={withoutAll(typeOptions)} onChange={setType} />
            <TextField label="Nama" name="name" defaultValue={property?.name} maxLength={100} autoComplete="off" error={errors.name} />
            <ChoiceGroup legend="Penghuni" name="policy" value={policy} options={withoutAll(policyOptions)} onChange={setPolicy} />
            <TextArea
              label="Tentang tempat ini"
              name="description"
              defaultValue={property?.description}
              maxLength={2000}
              hint="Misalnya suasana, area bersama, dan jarak ke kampus atau jalan utama."
              error={errors.description}
            />
            <TextField label="Alamat" name="address" defaultValue={property?.address} maxLength={300} autoComplete="off" error={errors.address} />
            <TextField label="Kota atau kabupaten" name="city" defaultValue={property?.city} maxLength={100} autoComplete="off" error={errors.city} />
            <div>
              <h2 className="font-semibold">Titik di peta</h2>
              <p className="mt-1 mb-3 text-sm text-muted">Perbesar peta, lalu ketuk letak bangunannya. Boleh diisi nanti.</p>
              <Suspense fallback={<div className="h-72 rounded-card bg-surface" />}>
                <LocationPicker value={point} onChange={setPoint} />
              </Suspense>
              {errors.location && <p className="mt-2 text-sm font-medium text-danger">{errors.location}</p>}
            </div>
            <TextArea label="Peraturan" name="rules" defaultValue={property?.rules.join('\n')} hint="Satu peraturan per baris." error={errors.rules} />
            <CheckField
              label="Tampilkan di website"
              name="is_published"
              defaultChecked={property?.is_published ?? false}
              hint="Selama tidak dicentang, pengunjung tidak bisa melihat properti ini."
            />
            <FormError error={save.error} />
            <SubmitButton pending={save.isPending}>{property ? 'Simpan perubahan' : 'Tambah properti'}</SubmitButton>
          </div>
        </Card>
      </form>
    </div>
  )
}
