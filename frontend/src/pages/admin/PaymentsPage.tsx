import { useSearchParams } from 'react-router'
import { AdminState, Card } from '../../components/AdminState'
import { BillingBadge } from '../../components/BillingBadge'
import { ChoiceGroup } from '../../components/ChoiceGroup'
import { DialogActions, DialogButton } from '../../components/DialogButton'
import { FormError, TextArea } from '../../components/form'
import { PageTitle } from '../../components/PageTitle'
import { Pagination } from '../../components/Pagination'
import { fieldErrors } from '../../lib/api'
import { paymentStatusLabel, proofUrl, receiptUrl, useAcceptPayment, usePayments, useRejectPayment, type Payment } from '../../lib/billing'
import { formatRupiah } from '../../lib/catalog'
import { formatDate, formatMoment, formatPeriod } from '../../lib/dates'

const filters = [...Object.entries(paymentStatusLabel).map(([value, label]) => ({ value, label })), { value: 'semua', label: 'Semua' }]

export function PaymentsPage() {
  const [params, setParams] = useSearchParams()
  const status = filters.find((f) => f.value === params.get('status'))?.value ?? 'menunggu'
  const page = Math.max(1, Number.parseInt(params.get('hal') ?? '1') || 1)
  const { data, error, refetch } = usePayments(status === 'semua' ? '' : status, page)
  if (!data) return <AdminState title="Bukti bayar" error={error} onRetry={() => void refetch()} />

  return (
    <div className="max-w-4xl">
      <PageTitle title="Bukti bayar">Cocokkan dengan mutasi rekening sebelum menerima.</PageTitle>
      <div className="mt-8">
        <ChoiceGroup legend="Status" hideLegend name="status" value={status} options={filters} onChange={(value) => setParams({ status: value })} />
      </div>
      <div className="mt-6 grid gap-4">
        {data.data.length === 0 ? (
          <Card>
            <p className="text-muted">{status === 'menunggu' ? 'Tidak ada bukti yang perlu diperiksa.' : 'Tidak ada pembayaran dengan status ini.'}</p>
          </Card>
        ) : (
          data.data.map((payment) => <PaymentCard key={payment.id} payment={payment} />)
        )}
      </div>
      <Pagination page={page} pages={Math.ceil(data.meta.total / data.meta.per_page)} onChange={(hal) => setParams({ status, hal: String(hal) })} />
    </div>
  )
}

function PaymentCard({ payment: p }: { payment: Payment }) {
  const accept = useAcceptPayment(p.id)
  return (
    <article className="flex flex-col gap-6 rounded-card bg-white p-6 sm:flex-row">
      {p.has_proof && (
        <a href={proofUrl(p.id)} target="_blank" rel="noreferrer" className="shrink-0 self-start rounded-control">
          <img src={proofUrl(p.id)} alt={`Bukti transfer dari ${p.tenant_name}. Buka ukuran penuh`} loading="lazy" className="h-56 w-full rounded-control bg-surface object-cover object-top sm:w-40" />
        </a>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{p.tenant_name}</h2>
            <p className="mt-1 text-sm text-muted">
              {p.unit_name}, {p.property_name}
            </p>
          </div>
          <BillingBadge status={p.status} />
        </div>
        <p className="mt-4 text-xl font-semibold tracking-tight">{formatRupiah(p.amount)}</p>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          Untuk {formatPeriod(p.period)}. {p.method === 'tunai' ? 'Tunai' : 'Transfer'} tanggal {formatDate(p.paid_on)}, dicatat {formatMoment(p.created_at)}.
        </p>
        {p.reject_reason && p.status === 'ditolak' && <p className="mt-3 text-sm">Alasan ditolak: {p.reject_reason}</p>}
        <div className="mt-5 flex flex-wrap gap-2">
          {p.status === 'menunggu' && (
            <>
              <button
                type="button"
                disabled={accept.isPending}
                onClick={() => accept.mutate()}
                className="min-h-11 rounded-control bg-ink px-5 text-sm font-semibold text-white transition-colors enabled:hover:bg-ink/85 disabled:opacity-60"
              >
                {accept.isPending ? 'Tunggu sebentar...' : 'Uang sudah masuk'}
              </button>
              <RejectDialog payment={p} label="Tolak" />
            </>
          )}
          {p.status === 'diterima' && (
            <>
              <a href={receiptUrl(p.id)} className="flex min-h-11 items-center rounded-control bg-surface px-4 text-sm font-semibold transition-colors hover:bg-line">
                Unduh kwitansi
              </a>
              <RejectDialog payment={p} label="Batalkan pembayaran" />
            </>
          )}
        </div>
        <div className="mt-3">
          <FormError error={accept.error} />
        </div>
      </div>
    </article>
  )
}

function RejectDialog({ payment, label }: { payment: Payment; label: string }) {
  const reject = useRejectPayment(payment.id)
  return (
    <DialogButton label={label} title={`${label} ${formatRupiah(payment.amount)}?`} look="danger">
      {(close) => (
        <form
          noValidate
          className="grid gap-6"
          onSubmit={(e) => {
            e.preventDefault()
            reject.mutate(String(new FormData(e.currentTarget).get('reason')), { onSuccess: close })
          }}
        >
          <p className="leading-relaxed text-muted">
            {payment.tenant_name} melihat alasan ini dan bisa mengirim bukti lagi.
            {payment.status === 'diterima' && ' Kwitansi yang sudah terbit tidak bisa diunduh lagi.'}
          </p>
          <TextArea label="Alasan" name="reason" rows={3} maxLength={300} hint="Misalnya jumlahnya kurang atau fotonya buram." error={fieldErrors(reject.error).reason} />
          <FormError error={reject.error} />
          <DialogActions close={close} pending={reject.isPending} action={label} danger />
        </form>
      )}
    </DialogButton>
  )
}
