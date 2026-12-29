import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AdminState, Card } from '../../components/AdminState'
import { ChoiceGroup } from '../../components/ChoiceGroup'
import { FormError, TextArea } from '../../components/form'
import { PageTitle } from '../../components/PageTitle'
import { Pagination } from '../../components/Pagination'
import { formatDate, formatMoment } from '../../lib/dates'
import { whatsAppLink } from '../../lib/site'
import { inquiryStatusLabel, inquiryTypeLabel, useInquiries, useUpdateInquiry, type Inquiry, type InquiryStatus } from '../../lib/tenancy'

const statuses = Object.entries(inquiryStatusLabel).map(([value, label]) => ({ value, label }))
const filters = [...statuses, { value: 'semua', label: 'Semua' }]

export function InquiriesPage() {
  const [params, setParams] = useSearchParams()
  const chosen = params.get('status')
  const status = filters.some((f) => f.value === chosen) ? chosen! : 'baru'
  const page = Math.max(1, Number.parseInt(params.get('hal') ?? '1') || 1)
  const { data, error, refetch } = useInquiries(status === 'semua' ? '' : status, page)
  if (!data) return <AdminState title="Permintaan" error={error} onRetry={() => void refetch()} />

  return (
    <div className="max-w-4xl">
      <PageTitle title="Permintaan">Survei dan booking yang dikirim pengunjung dari website.</PageTitle>
      <div className="mt-8">
        <ChoiceGroup legend="Status" hideLegend name="status" value={status} options={filters} onChange={(value) => setParams({ status: value })} />
      </div>
      <div className="mt-6 grid gap-4">
        {data.data.length === 0 ? (
          <Card>
            <p className="text-muted">
              {status === 'baru' ? 'Tidak ada permintaan baru. Kalau ada yang masuk, tampilnya di sini.' : 'Tidak ada permintaan dengan status ini.'}
            </p>
          </Card>
        ) : (
          data.data.map((inquiry) => <InquiryCard key={inquiry.id} inquiry={inquiry} />)
        )}
      </div>
      <Pagination page={page} pages={Math.ceil(data.meta.total / data.meta.per_page)} onChange={(hal) => setParams({ status, hal: String(hal) })} />
    </div>
  )
}

function InquiryCard({ inquiry: q }: { inquiry: Inquiry }) {
  const update = useUpdateInquiry(q.id)
  const [note, setNote] = useState(q.owner_note)
  const place = `${q.unit_name}, ${q.property_name}`
  const chat = whatsAppLink(`Halo ${q.name}, saya pemilik ${q.property_name}. Terima kasih sudah mengajukan ${q.type} untuk ${q.unit_name} tanggal ${formatDate(q.preferred_date)}.`, q.phone)
  const change = (status: InquiryStatus) => update.mutate({ status, owner_note: note })

  return (
    <article className="rounded-card bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{q.name}</h2>
          <p className="mt-1">
            {inquiryTypeLabel[q.type]} {place}
          </p>
          <p className="mt-1 text-sm text-muted">
            Untuk {formatDate(q.preferred_date)}. Dikirim {formatMoment(q.created_at)}.
          </p>
        </div>
        <span className="rounded-lg bg-surface px-2.5 py-1 text-sm font-semibold">{inquiryStatusLabel[q.status]}</span>
      </div>
      {q.message && <p className="mt-4 max-w-[65ch] rounded-control bg-surface px-4 py-3 leading-relaxed whitespace-pre-line">{q.message}</p>}
      <div className="mt-4">
        <TextArea label="Catatan untuk diri sendiri" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="mt-4">
        <FormError error={update.error} />
      </div>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <ChoiceGroup legend="Ubah status" name={`status-${q.id}`} value={q.status} options={statuses} onChange={(v) => change(v as InquiryStatus)} />
        <div className="flex flex-wrap gap-2">
          {note !== q.owner_note && (
            <button type="button" disabled={update.isPending} onClick={() => change(q.status)} className="min-h-11 rounded-control bg-surface px-5 text-sm font-semibold">
              Simpan catatan
            </button>
          )}
          {q.status === 'diterima' && (
            <Link
              to="/admin/penyewa/baru"
              state={{ name: q.name, phone: `+${q.phone}`, unitId: q.unit_id }}
              className="flex min-h-11 items-center rounded-control bg-surface px-5 text-sm font-semibold transition-colors hover:bg-line"
            >
              Jadikan penyewa
            </Link>
          )}
          {chat && (
            <a href={chat} target="_blank" rel="noreferrer" className="flex min-h-11 items-center rounded-control bg-ink px-5 text-sm font-semibold text-white">
              Balas di WhatsApp
            </a>
          )}
        </div>
      </div>
    </article>
  )
}
