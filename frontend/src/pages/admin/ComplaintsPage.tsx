import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AdminState, Card } from '../../components/AdminState'
import { ChoiceGroup } from '../../components/ChoiceGroup'
import { ComplaintBadge } from '../../components/ComplaintBadge'
import { FormError, TextArea } from '../../components/form'
import { PageTitle } from '../../components/PageTitle'
import { Pagination } from '../../components/Pagination'
import { complaintPhotoUrl, complaintStatusLabel, useComplaints, useUpdateComplaint, type AdminComplaint, type ComplaintStatus } from '../../lib/complaints'
import { formatMoment } from '../../lib/dates'
import { whatsAppLink } from '../../lib/site'

const statuses = Object.entries(complaintStatusLabel).map(([value, label]) => ({ value, label }))
const filters = [...statuses, { value: 'semua', label: 'Semua' }]

export function ComplaintsPage() {
  const [params, setParams] = useSearchParams()
  const status = filters.find((f) => f.value === params.get('status'))?.value ?? 'baru'
  const page = Math.max(1, Number.parseInt(params.get('hal') ?? '1') || 1)
  const { data, error, refetch } = useComplaints(status === 'semua' ? '' : status, page)
  if (!data) return <AdminState title="Keluhan" error={error} onRetry={() => void refetch()} />

  return (
    <div className="max-w-4xl">
      <PageTitle title="Keluhan">Kerusakan yang dilaporkan penyewa.</PageTitle>
      <div className="mt-8">
        <ChoiceGroup legend="Status" hideLegend name="status" value={status} options={filters} onChange={(value) => setParams({ status: value })} />
      </div>
      <div className="mt-6 grid gap-4">
        {data.data.length === 0 ? (
          <Card>
            <p className="text-muted">{status === 'baru' ? 'Tidak ada keluhan baru.' : 'Tidak ada keluhan dengan status ini.'}</p>
          </Card>
        ) : (
          data.data.map((complaint) => <ComplaintCard key={complaint.id} complaint={complaint} />)
        )}
      </div>
      <Pagination page={page} pages={Math.ceil(data.meta.total / data.meta.per_page)} onChange={(hal) => setParams({ status, hal: String(hal) })} />
    </div>
  )
}

function ComplaintCard({ complaint: c }: { complaint: AdminComplaint }) {
  const update = useUpdateComplaint(c.id)
  const [note, setNote] = useState(c.owner_note)
  const chat = whatsAppLink(`Halo ${c.tenant_name}, soal keluhan "${c.title}" di ${c.unit_name}:`, c.tenant_phone)
  const change = (status: ComplaintStatus) => update.mutate({ status, owner_note: note })

  return (
    <article className="rounded-card bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{c.title}</h2>
          <p className="mt-1 text-sm text-muted">
            <Link to={`/admin/penyewa/${c.tenant_id}`} className="rounded font-medium text-ink underline underline-offset-4">
              {c.tenant_name}
            </Link>
            , {c.unit_name} {c.property_name}, {formatMoment(c.created_at)}
          </p>
        </div>
        <ComplaintBadge status={c.status} />
      </div>
      <p className="mt-4 max-w-[65ch] leading-relaxed whitespace-pre-line">{c.description}</p>
      {c.has_photo && (
        <a href={complaintPhotoUrl(c.id)} target="_blank" rel="noreferrer" className="mt-4 inline-block rounded-control">
          <img src={complaintPhotoUrl(c.id)} alt={`Foto keluhan ${c.title}. Buka ukuran penuh`} loading="lazy" className="h-40 w-56 rounded-control bg-surface object-cover" />
        </a>
      )}
      <div className="mt-5">
        <TextArea label="Balasan untuk penyewa" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} hint="Ikut terkirim saat kamu mengubah status." />
      </div>
      <div className="mt-4">
        <FormError error={update.error} />
      </div>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <ChoiceGroup legend="Ubah status" name={`status-${c.id}`} value={c.status} options={statuses} onChange={(v) => change(v as ComplaintStatus)} />
        <div className="flex flex-wrap gap-2">
          {note !== c.owner_note && (
            <button type="button" disabled={update.isPending} onClick={() => change(c.status)} className="min-h-11 rounded-control bg-ink px-5 text-sm font-semibold text-white disabled:opacity-60">
              Kirim balasan
            </button>
          )}
          {chat && (
            <a href={chat} target="_blank" rel="noreferrer" className="flex min-h-11 items-center rounded-control bg-surface px-5 text-sm font-semibold transition-colors hover:bg-line">
              Hubungi di WhatsApp
            </a>
          )}
        </div>
      </div>
    </article>
  )
}
