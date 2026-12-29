import { useSearchParams } from 'react-router'
import { AdminState, Card } from '../../components/AdminState'
import { BillingBadge } from '../../components/BillingBadge'
import { ChoiceGroup } from '../../components/ChoiceGroup'
import { DialogActions, DialogButton } from '../../components/DialogButton'
import { FormError, MoneyField, SelectField, TextField } from '../../components/form'
import { PageTitle } from '../../components/PageTitle'
import { Pagination } from '../../components/Pagination'
import { fieldErrors } from '../../lib/api'
import {
  invoiceStatusLabel, receiptUrl, reminderMessage, useCancelInvoice, useInvoices, useRecordCash, useSaveInvoice, type BankAccount, type Invoice,
} from '../../lib/billing'
import { formatRupiah } from '../../lib/catalog'
import { formatDate, formatPeriod, recentPeriods, today } from '../../lib/dates'
import { readNumber } from '../../lib/numbers'
import { whatsAppLink } from '../../lib/site'
import { useSettings } from '../../lib/tenancy'

const filters = [{ value: '', label: 'Semua' }, ...Object.entries(invoiceStatusLabel).map(([value, label]) => ({ value, label }))]
const linkButton = 'flex min-h-11 items-center rounded-control px-4 text-sm font-semibold transition-colors'

export function InvoicesPage() {
  const [params, setParams] = useSearchParams()
  const status = filters.find((f) => f.value === params.get('status'))?.value ?? ''
  const periods = recentPeriods()
  const period = periods.find((p) => p === params.get('bulan')) ?? ''
  const page = Math.max(1, Number.parseInt(params.get('hal') ?? '1') || 1)
  const { data, error, refetch } = useInvoices(status, period, page)
  const settings = useSettings()
  if (!data) return <AdminState title="Tagihan" error={error} onRetry={() => void refetch()} />

  const go = (next: { status?: string; bulan?: string; hal?: number }) => {
    const all = { status, bulan: period, hal: 1, ...next }
    setParams(Object.entries({ ...all, hal: all.hal > 1 ? String(all.hal) : '' }).filter(([, v]) => v) as [string, string][])
  }

  return (
    <div className="max-w-4xl">
      <PageTitle title="Tagihan">Dibuat otomatis dari sewa yang sedang berjalan.</PageTitle>
      <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
        <ChoiceGroup legend="Status" hideLegend name="status" value={status} options={filters} onChange={(value) => go({ status: value })} />
        <div className="w-48">
          <SelectField label="Bulan" value={period} onChange={(e) => go({ bulan: e.target.value })}>
            <option value="">Semua bulan</option>
            {periods.map((p) => (
              <option key={p} value={p}>
                {formatPeriod(p)}
              </option>
            ))}
          </SelectField>
        </div>
      </div>
      <div className="mt-6 grid gap-4">
        {data.data.length === 0 ? (
          <Card>
            <p className="text-muted">
              {status || period ? 'Tidak ada tagihan yang cocok dengan pilihan ini.' : 'Belum ada tagihan. Tagihan pertama muncul setelah ada penyewa yang mulai menyewa.'}
            </p>
          </Card>
        ) : (
          data.data.map((invoice) => <InvoiceCard key={invoice.id} invoice={invoice} bank={settings.data} />)
        )}
      </div>
      <Pagination page={page} pages={Math.ceil(data.meta.total / data.meta.per_page)} onChange={(hal) => go({ hal })} />
    </div>
  )
}

function InvoiceCard({ invoice: v, bank }: { invoice: Invoice; bank?: BankAccount }) {
  const open = v.status === 'belum_bayar' || v.status === 'telat'
  const remind = open ? whatsAppLink(reminderMessage(v, bank, location.origin), v.tenant_phone) : null
  const restore = useCancelInvoice(v.id, 'restore')

  return (
    <article className="rounded-card bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{v.tenant_name}</h2>
          <p className="mt-1 text-sm text-muted">
            {v.unit_name}, {v.property_name}
          </p>
        </div>
        <BillingBadge status={v.status} />
      </div>
      <p className="mt-4 text-xl font-semibold tracking-tight">{formatRupiah(v.amount)}</p>
      <p className="mt-1 text-sm text-muted">
        Bulan {formatPeriod(v.period)}, jatuh tempo {formatDate(v.due_date)}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        {remind && (
          <a href={remind} target="_blank" rel="noreferrer" className={`${linkButton} bg-ink text-white hover:bg-ink/85`}>
            Ingatkan lewat WhatsApp
          </a>
        )}
        {open && (
          <>
            <CashDialog invoice={v} />
            <EditDialog invoice={v} />
            <CancelDialog invoice={v} />
          </>
        )}
        {v.status === 'lunas' && v.payment_id && (
          <a href={receiptUrl(v.payment_id)} className={`${linkButton} bg-surface hover:bg-line`}>
            Unduh kwitansi
          </a>
        )}
        {v.status === 'dibatalkan' && (
          <button type="button" disabled={restore.isPending} onClick={() => restore.mutate()} className={`${linkButton} bg-surface hover:bg-line`}>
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

function CashDialog({ invoice }: { invoice: Invoice }) {
  const record = useRecordCash(invoice.id)
  return (
    <DialogButton label="Catat bayar tunai" title={`Terima ${formatRupiah(invoice.amount)} tunai`}>
      {(close) => (
        <form
          noValidate
          className="grid gap-6"
          onSubmit={(e) => {
            e.preventDefault()
            record.mutate(String(new FormData(e.currentTarget).get('paid_on')), { onSuccess: close })
          }}
        >
          <p className="leading-relaxed text-muted">
            Tagihan {invoice.tenant_name} bulan {formatPeriod(invoice.period)} menjadi lunas, dan kwitansinya langsung terbit.
          </p>
          <TextField label="Tanggal diterima" name="paid_on" type="date" defaultValue={today()} max={today()} error={fieldErrors(record.error).paid_on} />
          <FormError error={record.error} />
          <DialogActions close={close} pending={record.isPending} action="Catat lunas" />
        </form>
      )}
    </DialogButton>
  )
}

function EditDialog({ invoice }: { invoice: Invoice }) {
  const save = useSaveInvoice(invoice.id)
  const errors = fieldErrors(save.error)
  return (
    <DialogButton label="Ubah" title="Ubah tagihan ini">
      {(close) => (
        <form
          noValidate
          className="grid gap-6"
          onSubmit={(e) => {
            e.preventDefault()
            const form = new FormData(e.currentTarget)
            save.mutate({ amount: readNumber(form.get('amount')) ?? 0, due_date: String(form.get('due_date')) }, { onSuccess: close })
          }}
        >
          <p className="leading-relaxed text-muted">Hanya mengubah bulan ini. Untuk mengubah harga seterusnya, buka halaman penyewa.</p>
          <MoneyField label="Jumlah (Rp)" name="amount" defaultValue={invoice.amount} error={errors.amount} />
          <TextField label="Jatuh tempo" name="due_date" type="date" defaultValue={invoice.due_date} error={errors.due_date} />
          <FormError error={save.error} />
          <DialogActions close={close} pending={save.isPending} action="Simpan" />
        </form>
      )}
    </DialogButton>
  )
}

function CancelDialog({ invoice }: { invoice: Invoice }) {
  const cancel = useCancelInvoice(invoice.id, 'cancel')
  return (
    <DialogButton label="Batalkan" title="Batalkan tagihan ini?" look="danger">
      {(close) => (
        <form
          className="grid gap-6"
          onSubmit={(e) => {
            e.preventDefault()
            cancel.mutate(undefined, { onSuccess: close })
          }}
        >
          <p className="leading-relaxed text-muted">
            {invoice.tenant_name} tidak perlu membayar bulan {formatPeriod(invoice.period)}, dan tagihannya hilang dari akunnya. Kamu masih bisa mengaktifkannya lagi.
          </p>
          <FormError error={cancel.error} />
          <DialogActions close={close} pending={cancel.isPending} action="Batalkan tagihan" danger />
        </form>
      )}
    </DialogButton>
  )
}
