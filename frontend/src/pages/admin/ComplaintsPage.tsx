import { MessageCircle } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AdminState, Empty, Refreshing } from '../../components/AdminState'
import { OutLink } from '../../components/ButtonLink'
import { ChoiceGroup } from '../../components/ChoiceGroup'
import { ComplaintBadge } from '../../components/ComplaintBadge'
import { FormError, TextArea } from '../../components/form'
import { Spinner } from '../../components/Loading'
import { PageTitle } from '../../components/PageTitle'
import { Pagination } from '../../components/Pagination'
import { complaintPhotoUrl, complaintStatusLabel, useComplaints, useUpdateComplaint, type AdminComplaint, type ComplaintStatus } from '../../lib/complaints'
import { formatMoment } from '../../lib/dates'
import { whatsAppLink } from '../../lib/site'

const filters = [...Object.entries(complaintStatusLabel).map(([value, label]) => ({ value, label })), { value: 'semua', label: 'Semua' }]
const emptyTitle: Record<string, string> = { baru: 'Tidak ada keluhan baru', dikerjakan: 'Tidak ada yang sedang dikerjakan', selesai: 'Belum ada yang selesai', semua: 'Belum ada keluhan' }

export function ComplaintsPage() {
  const [params, setParams] = useSearchParams()
  const status = filters.find((f) => f.value === params.get('status'))?.value ?? 'baru'
  const page = Math.max(1, Number.parseInt(params.get('hal') ?? '1') || 1)
  const { data, error, isPlaceholderData, refetch } = useComplaints(status === 'semua' ? '' : status, page)
  if (!data) return <AdminState title="Keluhan" error={error} onRetry={() => void refetch()} />

  return (
    <div className="max-w-4xl">
      <PageTitle title="Keluhan">Kerusakan yang dilaporkan penyewa. Balasanmu terlihat di akun mereka.</PageTitle>
      <div className="mt-8">
        <ChoiceGroup legend="Status" hideLegend name="status" value={status} options={filters} onChange={(value) => setParams({ status: value })} />
      </div>
      <Refreshing when={isPlaceholderData}>
        <div className="mt-6 grid gap-4">
          {data.data.length === 0 ? (
            <Empty title={emptyTitle[status]}>{status === 'baru' ? 'Kalau ada penyewa yang melapor, tampilnya di sini.' : undefined}</Empty>
          ) : (
            data.data.map((complaint) => <ComplaintCard key={complaint.id} complaint={complaint} />)
          )}
        </div>
        <Pagination page={page} pages={Math.ceil(data.meta.total / data.meta.per_page)} onChange={(hal) => setParams({ status, hal: String(hal) })} />
      </Refreshing>
    </div>
  )
}

const button = 'inline-flex min-h-11 items-center gap-2 rounded-control px-4 text-sm font-semibold transition-colors disabled:opacity-60'
const primary = `${button} bg-ink text-white hover:bg-ink/85`
const quiet = `${button} bg-surface hover:bg-line`
const moved: Record<ComplaintStatus, string> = { baru: 'dibuka lagi', dikerjakan: 'ditandai sedang dikerjakan', selesai: 'ditandai selesai' }

function ComplaintCard({ complaint: c }: { complaint: AdminComplaint }) {
  const [note, setNote] = useState(c.owner_note)
  const undo = useUpdateComplaint(c.id, () => `"${c.title}" dikembalikan ke ${complaintStatusLabel[c.status]}`)
  const update = useUpdateComplaint(c.id, ({ status }) => ({
    text: `"${c.title}" ${moved[status]}`,
    action: { label: 'Urungkan', onClick: () => undo.mutate({ status: c.status, owner_note: note }) },
  }))
  const reply = useUpdateComplaint(c.id, () => `Balasan untuk ${c.tenant_name} sudah terkirim`)
  const chat = whatsAppLink(`Halo ${c.tenant_name}, soal keluhan "${c.title}" di ${c.unit_name}:`, c.tenant_phone)
  const move = (status: ComplaintStatus) => update.mutate({ status, owner_note: note })
  const changed = note !== c.owner_note

  return (
    <article className="rounded-card bg-white p-5 sm:p-6">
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
        <TextArea label="Balasan untuk penyewa" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} hint={c.status === 'baru' ? 'Ikut terkirim saat kamu menekan salah satu tombol di bawah.' : undefined} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {c.status === 'baru' && (
          <button type="button" disabled={update.isPending} onClick={() => move('dikerjakan')} className={primary}>
            Mulai dikerjakan
          </button>
        )}
        {c.status !== 'selesai' && (
          <button type="button" disabled={update.isPending} onClick={() => move('selesai')} className={c.status === 'dikerjakan' ? primary : quiet}>
            Sudah selesai
          </button>
        )}
        {c.status === 'selesai' && (
          <button type="button" disabled={update.isPending} onClick={() => move('dikerjakan')} className={quiet}>
            Buka lagi
          </button>
        )}
        {changed && (
          <button type="button" disabled={reply.isPending} onClick={() => reply.mutate({ status: c.status, owner_note: note })} className={quiet}>
            {reply.isPending && <Spinner />}
            Kirim balasan saja
          </button>
        )}
        {chat && (
          <OutLink href={chat} newTab>
            <MessageCircle className="size-4" aria-hidden="true" />
            WhatsApp
          </OutLink>
        )}
        {update.isPending && <Spinner />}
      </div>
      <div className="mt-4 empty:hidden">
        <FormError error={update.error ?? undo.error ?? reply.error} />
      </div>
    </article>
  )
}
