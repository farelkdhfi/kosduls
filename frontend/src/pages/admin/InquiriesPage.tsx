import { MessageCircle } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { AdminState, Empty, Refreshing } from '../../components/AdminState'
import { OutLink } from '../../components/ButtonLink'
import { ChoiceGroup } from '../../components/ChoiceGroup'
import { FormError, TextArea } from '../../components/form'
import { Spinner } from '../../components/Loading'
import { PageTitle } from '../../components/PageTitle'
import { Pagination } from '../../components/Pagination'
import { formatDate, formatMoment } from '../../lib/dates'
import { whatsAppLink } from '../../lib/site'
import { inquiryTypeLabel, useInquiries, useUpdateInquiry, type Inquiry, type InquiryStatus } from '../../lib/tenancy'

const label: Record<InquiryStatus, string> = { baru: 'Baru', diproses: 'Sudah dihubungi', diterima: 'Jadi menyewa', ditolak: 'Tidak jadi' }
const filters = [...Object.entries(label).map(([value, text]) => ({ value, label: text })), { value: 'semua', label: 'Semua' }]
const emptyTitle: Record<string, string> = {
  baru: 'Tidak ada permintaan baru',
  diproses: 'Tidak ada yang sedang dihubungi',
  diterima: 'Belum ada yang jadi menyewa',
  ditolak: 'Tidak ada yang batal',
  semua: 'Belum ada permintaan',
}

export function InquiriesPage() {
  const [params, setParams] = useSearchParams()
  const status = filters.find((f) => f.value === params.get('status'))?.value ?? 'baru'
  const page = Math.max(1, Number.parseInt(params.get('hal') ?? '1') || 1)
  const { data, error, isPlaceholderData, refetch } = useInquiries(status === 'semua' ? '' : status, page)
  if (!data) return <AdminState title="Survei dan booking" error={error} onRetry={() => void refetch()} />

  return (
    <div className="max-w-4xl">
      <PageTitle title="Survei dan booking">Permintaan yang dikirim pengunjung dari website.</PageTitle>
      <div className="mt-8">
        <ChoiceGroup legend="Status" hideLegend name="status" value={status} options={filters} onChange={(value) => setParams({ status: value })} />
      </div>
      <Refreshing when={isPlaceholderData}>
        <div className="mt-6 grid gap-4">
          {data.data.length === 0 ? (
            <Empty title={emptyTitle[status]}>{status === 'baru' || status === 'semua' ? 'Kalau ada pengunjung yang mengajukan survei atau booking, tampilnya di sini.' : undefined}</Empty>
          ) : (
            data.data.map((inquiry) => <InquiryCard key={inquiry.id} inquiry={inquiry} />)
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

function InquiryCard({ inquiry: q }: { inquiry: Inquiry }) {
  const navigate = useNavigate()
  const [note, setNote] = useState(q.owner_note)
  const [writing, setWriting] = useState(q.owner_note !== '')
  const undo = useUpdateInquiry(q.id, () => `${q.name} dikembalikan ke ${label[q.status]}`)
  const update = useUpdateInquiry(q.id, ({ status }) => ({
    text: `${q.name} dipindahkan ke ${label[status]}`,
    action: { label: 'Urungkan', onClick: () => undo.mutate({ status: q.status, owner_note: note }) },
  }))
  const saveNote = useUpdateInquiry(q.id, () => 'Catatan sudah tersimpan')
  const chat = whatsAppLink(`Halo ${q.name}, saya pemilik ${q.property_name}. Terima kasih sudah mengajukan ${q.type} untuk ${q.unit_name} tanggal ${formatDate(q.preferred_date)}.`, q.phone)
  const move = (status: InquiryStatus, after?: () => void) => update.mutate({ status, owner_note: note }, { onSuccess: after })
  const fillTenant = () => void navigate('/admin/penyewa/baru', { state: { name: q.name, phone: `+${q.phone}`, unitId: q.unit_id } })

  return (
    <article className="rounded-card bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{q.name}</h2>
          <p className="mt-1">
            {inquiryTypeLabel[q.type]} {q.unit_name}, {q.property_name}
          </p>
          <p className="mt-1 text-sm text-muted">
            Untuk {formatDate(q.preferred_date)}. Dikirim {formatMoment(q.created_at)}.
          </p>
        </div>
        <span className="rounded-lg bg-surface px-2.5 py-1 text-sm font-semibold">{label[q.status]}</span>
      </div>
      {q.message && <p className="mt-4 max-w-[65ch] rounded-control bg-surface px-4 py-3 leading-relaxed whitespace-pre-line">{q.message}</p>}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {chat && (
          <OutLink href={chat} variant={q.status === 'baru' ? 'primary' : 'quiet'} newTab>
            <MessageCircle className="size-4" aria-hidden="true" />
            Balas di WhatsApp
          </OutLink>
        )}
        {q.status === 'baru' && (
          <button type="button" disabled={update.isPending} onClick={() => move('diproses')} className={quiet}>
            Sudah dihubungi
          </button>
        )}
        {(q.status === 'baru' || q.status === 'diproses') && (
          <button type="button" disabled={update.isPending} onClick={() => move('diterima', fillTenant)} className={q.status === 'diproses' ? primary : quiet}>
            Jadi menyewa
          </button>
        )}
        {q.status === 'diterima' && (
          <button type="button" onClick={fillTenant} className={primary}>
            Isi sebagai penyewa
          </button>
        )}
        {(q.status === 'baru' || q.status === 'diproses') && (
          <button type="button" disabled={update.isPending} onClick={() => move('ditolak')} className={`${button} text-danger hover:bg-danger-soft`}>
            Tidak jadi
          </button>
        )}
        {q.status === 'ditolak' && (
          <button type="button" disabled={update.isPending} onClick={() => move('baru')} className={quiet}>
            Kembalikan ke Baru
          </button>
        )}
        {!writing && (
          <button type="button" onClick={() => setWriting(true)} className={`${button} text-muted hover:bg-surface hover:text-ink`}>
            Tambah catatan
          </button>
        )}
        {update.isPending && <Spinner />}
      </div>

      {writing && (
        <div className="mt-5 grid gap-3">
          <TextArea label="Catatan untuk diri sendiri" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          {note !== q.owner_note && (
            <div>
              <button type="button" disabled={saveNote.isPending} onClick={() => saveNote.mutate({ status: q.status, owner_note: note })} className={quiet}>
                {saveNote.isPending && <Spinner />}
                Simpan catatan
              </button>
            </div>
          )}
        </div>
      )}
      <div className="mt-4 empty:hidden">
        <FormError error={update.error ?? undo.error ?? saveNote.error} />
      </div>
    </article>
  )
}
