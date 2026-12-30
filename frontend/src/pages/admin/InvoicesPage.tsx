import { useSearchParams } from 'react-router'
import { AdminState, Card } from '../../components/AdminState'
import { BillingBadge } from '../../components/BillingBadge'
import { AddInvoiceDialog, CancelInvoiceDialog, EditInvoiceDialog, RecordPaymentDialog, RejectPaymentDialog } from '../../components/BillingDialogs'
import { ChoiceGroup } from '../../components/ChoiceGroup'
import { FormError, SelectField } from '../../components/form'
import { InvoiceAmount } from '../../components/InvoiceAmount'
import { PageTitle } from '../../components/PageTitle'
import { Pagination } from '../../components/Pagination'
import { PaymentHistory } from '../../components/PaymentHistory'
import { SearchBox } from '../../components/SearchBox'
import { invoiceStatusLabel, invoiceTitle, isOpen, reminderMessage, useCancelInvoice, useInvoices, type BankAccount, type Invoice } from '../../lib/billing'
import { formatPeriod, recentPeriods } from '../../lib/dates'
import { whatsAppLink } from '../../lib/site'
import { useSettings } from '../../lib/tenancy'

const filters = [{ value: '', label: 'Semua' }, ...Object.entries(invoiceStatusLabel).map(([value, label]) => ({ value, label }))]

export function InvoicesPage() {
  const [params, setParams] = useSearchParams()
  const status = filters.find((f) => f.value === params.get('status'))?.value ?? ''
  const periods = recentPeriods()
  const period = periods.find((p) => p === params.get('bulan')) ?? ''
  const type = ['kos', 'kontrakan'].find((t) => t === params.get('jenis')) ?? ''
  const q = params.get('cari') ?? ''
  const page = Math.max(1, Number.parseInt(params.get('hal') ?? '1') || 1)
  const { data, error, refetch } = useInvoices({ status, period, type, q, page })
  const settings = useSettings()
  if (!data) return <AdminState title="Tagihan" error={error} onRetry={() => void refetch()} />

  const go = (next: Partial<Record<'status' | 'bulan' | 'jenis' | 'cari' | 'hal', string>>) => {
    const all = { status, bulan: period, jenis: type, cari: q, ...next }
    setParams(Object.entries(all).filter(([, v]) => v) as [string, string][])
  }

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageTitle title="Tagihan">Tagihan sewa dibuat otomatis. Biaya lain bisa kamu tambahkan sendiri.</PageTitle>
        <AddInvoiceDialog look="primary" />
      </div>
      <div className="mt-8 grid gap-4">
        <ChoiceGroup legend="Status" hideLegend name="status" value={status} options={filters} onChange={(value) => go({ status: value })} />
        <div className="grid items-end gap-3 sm:grid-cols-[1fr_11rem_11rem]">
          <SearchBox label="Cari penyewa atau unit" value={q} onSearch={(cari) => go({ cari })} />
          <SelectField label="Bulan" value={period} onChange={(e) => go({ bulan: e.target.value })}>
            <option value="">Semua bulan</option>
            {periods.map((p) => (
              <option key={p} value={p}>
                {formatPeriod(p)}
              </option>
            ))}
          </SelectField>
          <SelectField label="Jenis" value={type} onChange={(e) => go({ jenis: e.target.value })}>
            <option value="">Semua jenis</option>
            <option value="kos">Kos</option>
            <option value="kontrakan">Kontrakan</option>
          </SelectField>
        </div>
      </div>
      <div className="mt-6 grid gap-4">
        {data.data.length === 0 ? (
          <Card>
            <p className="text-muted">
              {status || period || type || q
                ? 'Tidak ada tagihan yang cocok dengan pilihan ini.'
                : 'Belum ada tagihan. Tagihan pertama muncul setelah ada penyewa yang mulai menyewa.'}
            </p>
          </Card>
        ) : (
          data.data.map((invoice) => <InvoiceCard key={invoice.id} invoice={invoice} bank={settings.data} />)
        )}
      </div>
      <Pagination page={page} pages={Math.ceil(data.meta.total / data.meta.per_page)} onChange={(hal) => go({ hal: String(hal) })} />
    </div>
  )
}

function InvoiceCard({ invoice: v, bank }: { invoice: Invoice; bank?: BankAccount }) {
  const open = isOpen(v)
  const remind = open ? whatsAppLink(reminderMessage(v, bank, location.origin), v.tenant_phone) : null
  const restore = useCancelInvoice(v.id, 'restore')

  return (
    <article className="rounded-card bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{v.tenant_name}</h2>
          <p className="mt-1 text-sm text-muted">
            {invoiceTitle(v)}. {v.unit_name}, {v.property_name}
          </p>
        </div>
        <BillingBadge status={v.status} />
      </div>
      <InvoiceAmount invoice={v} />
      <PaymentHistory payments={v.payments} actions={(p) => p.status === 'diterima' && <RejectPaymentDialog payment={p} />} />
      <div className="mt-5 flex flex-wrap gap-2 empty:hidden">
        {remind && (
          <a href={remind} target="_blank" rel="noreferrer" className="flex min-h-11 items-center rounded-control bg-ink px-4 text-sm font-semibold text-white transition-colors hover:bg-ink/85">
            Ingatkan lewat WhatsApp
          </a>
        )}
        {open && (
          <>
            <RecordPaymentDialog invoice={v} />
            <EditInvoiceDialog invoice={v} />
            {v.paid === 0 && <CancelInvoiceDialog invoice={v} />}
          </>
        )}
        {v.status === 'dibatalkan' && (
          <button type="button" disabled={restore.isPending} onClick={() => restore.mutate()} className="flex min-h-11 items-center rounded-control bg-surface px-4 text-sm font-semibold transition-colors hover:bg-line">
            Aktifkan lagi
          </button>
        )}
      </div>
      {restore.error && (
        <div className="mt-4">
          <FormError error={restore.error} />
        </div>
      )}
    </article>
  )
}
