import { useSearchParams } from 'react-router'
import { AdminState, Empty, Refreshing } from '../../components/AdminState'
import { BillingBadge } from '../../components/BillingBadge'
import { AcceptPaymentDialog, RejectPaymentDialog } from '../../components/BillingDialogs'
import { ButtonLink, OutLink } from '../../components/ButtonLink'
import { ChoiceGroup } from '../../components/ChoiceGroup'
import { PageTitle } from '../../components/PageTitle'
import { Pagination } from '../../components/Pagination'
import { invoiceTitle, methodLabel, proofUrl, receiptUrl, usePayments, type Payment } from '../../lib/billing'
import { formatRupiah } from '../../lib/catalog'
import { formatDate, formatMoment } from '../../lib/dates'

const filters = [
  { value: 'menunggu', label: 'Perlu diperiksa' },
  { value: 'diterima', label: 'Diterima' },
  { value: 'ditolak', label: 'Ditolak' },
  { value: 'semua', label: 'Semua' },
]
const types = [
  { value: '', label: 'Kos dan kontrakan' },
  { value: 'kos', label: 'Kos' },
  { value: 'kontrakan', label: 'Kontrakan' },
]

export function PaymentsPage() {
  const [params, setParams] = useSearchParams()
  const status = filters.find((f) => f.value === params.get('status'))?.value ?? 'menunggu'
  // Saringan jenis tidak tampil di daftar yang perlu diperiksa, jadi tidak boleh diam-diam berlaku.
  const type = status === 'menunggu' ? '' : (types.find((t) => t.value === params.get('jenis'))?.value ?? '')
  const page = Math.max(1, Number.parseInt(params.get('hal') ?? '1') || 1)
  const { data, error, isPlaceholderData, refetch } = usePayments(status === 'semua' ? '' : status, type, page)
  if (!data) return <AdminState title="Bukti transfer" error={error} onRetry={() => void refetch()} />
  const go = (next: Record<string, string>) => setParams(Object.entries({ status, jenis: type, ...next }).filter(([, v]) => v))

  return (
    <div className="max-w-5xl">
      <PageTitle title="Bukti transfer">Cocokkan jumlahnya dengan mutasi rekening sebelum menerima.</PageTitle>
      <div className="mt-8 flex flex-wrap justify-between gap-4">
        <ChoiceGroup legend="Status" hideLegend name="status" value={status} options={filters} onChange={(value) => go({ status: value })} />
        {status !== 'menunggu' && <ChoiceGroup legend="Jenis" hideLegend name="jenis" value={type} options={types} onChange={(value) => go({ jenis: value })} />}
      </div>
      <Refreshing when={isPlaceholderData}>
        <div className="mt-8 grid gap-4">
          {data.data.length > 0 ? (
            data.data.map((payment) => <PaymentCard key={payment.id} payment={payment} />)
          ) : status === 'menunggu' ? (
            <Empty title="Semua bukti sudah diperiksa" action={<ButtonLink to="/admin/tagihan" variant="quiet">Lihat tagihan</ButtonLink>}>
              Bukti transfer yang dikirim penyewa dari akunnya tampil di sini.
            </Empty>
          ) : (
            <Empty title="Tidak ada pembayaran yang cocok dengan pilihan ini" />
          )}
        </div>
        <Pagination page={page} pages={Math.ceil(data.meta.total / data.meta.per_page)} onChange={(hal) => go({ hal: String(hal) })} />
      </Refreshing>
    </div>
  )
}

function PaymentCard({ payment: p }: { payment: Payment }) {
  return (
    <article className="flex flex-col gap-5 rounded-card bg-white p-5 sm:flex-row sm:p-6">
      {p.has_proof && (
        <a href={proofUrl(p.id)} target="_blank" rel="noreferrer" className="shrink-0 rounded-control sm:self-start">
          <img src={proofUrl(p.id)} alt={`Bukti transfer dari ${p.tenant_name}. Buka ukuran penuh`} loading="lazy" className="h-56 w-full rounded-control bg-surface object-cover object-top sm:w-40" />
        </a>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{p.tenant_name}</h2>
            <p className="mt-0.5 text-sm text-muted">
              {p.unit_name}, {p.property_name}
            </p>
          </div>
          <BillingBadge status={p.status} />
        </div>
        <p className="mt-4 text-2xl font-semibold tracking-tight tabular-nums">{formatRupiah(p.amount)}</p>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          Untuk {invoiceTitle(p)}, tagihannya {formatRupiah(p.invoice_amount)}
          {p.remaining > 0 && p.remaining < p.invoice_amount && ` dengan sisa ${formatRupiah(p.remaining)}`}. {methodLabel[p.method]} tanggal {formatDate(p.paid_on)}, dicatat {formatMoment(p.created_at)}.
        </p>
        {p.note && <p className="mt-3 text-sm">Catatan: {p.note}</p>}
        {p.reject_reason && p.status === 'ditolak' && <p className="mt-3 text-sm">Alasan ditolak: {p.reject_reason}</p>}
        <div className="mt-5 flex flex-wrap gap-2 empty:hidden">
          {p.status === 'menunggu' && <AcceptPaymentDialog payment={p} />}
          {p.status === 'diterima' && <OutLink href={receiptUrl(p.id)}>Unduh kwitansi</OutLink>}
          {p.status !== 'ditolak' && <RejectPaymentDialog payment={p} />}
        </div>
      </div>
    </article>
  )
}
