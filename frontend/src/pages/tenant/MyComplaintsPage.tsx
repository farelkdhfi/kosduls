import { useState } from 'react'
import { AdminState, Card } from '../../components/AdminState'
import { ComplaintBadge } from '../../components/ComplaintBadge'
import { DialogActions, DialogButton } from '../../components/DialogButton'
import { FormError, SelectField, TextArea, TextField } from '../../components/form'
import { PageTitle } from '../../components/PageTitle'
import { fieldErrors } from '../../lib/api'
import { complaintPhotoUrl, useMyComplaints, useMyLeases, useSendComplaint, type Complaint, type MyLease } from '../../lib/complaints'
import { formatMoment } from '../../lib/dates'
import { shrinkImage } from '../../lib/image'

export function MyComplaintsPage() {
  const { data, error, refetch } = useMyComplaints()
  const { data: leases } = useMyLeases()
  if (!data) return <AdminState title="Keluhan" error={error} onRetry={() => void refetch()} />

  return (
    <div className="max-w-3xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageTitle title="Keluhan" />
        {leases && leases.length > 0 && <NewComplaint leases={leases} />}
      </div>
      <div className="mt-8 grid gap-4">
        {data.length === 0 ? (
          <Card>
            <p className="leading-relaxed text-muted">Belum ada keluhan. Kalau ada yang rusak, laporkan di sini supaya pemilik bisa memperbaikinya.</p>
          </Card>
        ) : (
          data.map((complaint) => <ComplaintCard key={complaint.id} complaint={complaint} />)
        )}
      </div>
    </div>
  )
}

function ComplaintCard({ complaint: c }: { complaint: Complaint }) {
  return (
    <article className="rounded-card bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{c.title}</h2>
          <p className="mt-1 text-sm text-muted">
            {c.unit_name}, dikirim {formatMoment(c.created_at)}
          </p>
        </div>
        <ComplaintBadge status={c.status} />
      </div>
      <p className="mt-4 max-w-[65ch] leading-relaxed whitespace-pre-line">{c.description}</p>
      {c.has_photo && (
        <a href={complaintPhotoUrl(c.id)} target="_blank" rel="noreferrer" className="mt-4 inline-block rounded-control">
          <img src={complaintPhotoUrl(c.id)} alt={`Foto keluhan ${c.title}`} loading="lazy" className="h-32 w-44 rounded-control bg-surface object-cover" />
        </a>
      )}
      {c.owner_note && (
        <div className="mt-5 rounded-control bg-surface px-4 py-3">
          <p className="text-sm font-semibold">Balasan pemilik</p>
          <p className="mt-1 leading-relaxed whitespace-pre-line">{c.owner_note}</p>
        </div>
      )}
    </article>
  )
}

function NewComplaint({ leases }: { leases: MyLease[] }) {
  const send = useSendComplaint()
  const [photo, setPhoto] = useState<File | null>(null)
  const errors = fieldErrors(send.error)

  return (
    <DialogButton label="Kirim keluhan" title="Apa yang rusak?" look="primary">
      {(close) => (
        <form
          noValidate
          className="grid gap-6"
          onSubmit={(e) => {
            e.preventDefault()
            const element = e.currentTarget
            const form = new FormData(element)
            const input = {
              leaseId: leases.length > 1 ? String(form.get('lease_id')) : String(leases[0].id),
              title: String(form.get('title')),
              description: String(form.get('description')),
            }
            void (photo ? shrinkImage(photo) : Promise.resolve(null)).then((small) =>
              send.mutate(
                { ...input, photo: small },
                {
                  onSuccess: () => {
                    close()
                    element.reset()
                    setPhoto(null)
                  },
                },
              ),
            )
          }}
        >
          {leases.length > 1 && (
            <SelectField label="Hunian" name="lease_id" error={errors.lease_id}>
              {leases.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.unit_name}, {l.property_name}
                </option>
              ))}
            </SelectField>
          )}
          <TextField label="Judul" name="title" maxLength={100} autoComplete="off" hint="Misalnya Keran kamar mandi bocor." error={errors.title} />
          <TextArea label="Ceritakan masalahnya" name="description" rows={4} maxLength={1000} hint="Sejak kapan, dan kapan kamu ada di tempat untuk perbaikan." error={errors.description} />
          <TextField label="Foto (boleh kosong)" type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} error={errors.photo} />
          <FormError error={send.error} />
          <DialogActions close={close} pending={send.isPending} action="Kirim keluhan" />
        </form>
      )}
    </DialogButton>
  )
}
