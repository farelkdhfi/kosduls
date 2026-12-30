import { ChevronDown, MessageCircle } from 'lucide-react'
import { useId, useState } from 'react'
import { Link } from 'react-router'
import { invoiceTitle, isOpen, reminderMessage, useCancelInvoice, type Invoice } from '../lib/billing'
import { formatRupiah } from '../lib/catalog'
import { dueText, formatDate } from '../lib/dates'
import { whatsAppLink } from '../lib/site'
import { useSettings } from '../lib/tenancy'
import { BillingBadge } from './BillingBadge'
import { CancelInvoiceDialog, EditInvoiceDialog, RecordPaymentDialog, RejectPaymentDialog } from './BillingDialogs'
import { ButtonLink, OutLink } from './ButtonLink'
import { FormError } from './form'
import { Spinner } from './Loading'
import { PaymentHistory } from './PaymentHistory'

/** Satu tagihan. Yang paling sering dipakai langsung terlihat, sisanya di "Rincian". */
export function InvoiceRow({ invoice: v, showTenant = true }: { invoice: Invoice; showTenant?: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const settings = useSettings()
  const id = useId()
  const open = isOpen(v)
  const partly = v.paid > 0 && v.remaining > 0
  const remind = open ? whatsAppLink(reminderMessage(v, settings.data, location.origin), v.tenant_phone) : null

  return (
    <article className="rounded-card bg-white p-5 sm:px-6">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <div className="min-w-0 flex-1 basis-52">
          <h3 className="font-semibold">{showTenant ? v.tenant_name : invoiceTitle(v)}</h3>
          <p className="mt-0.5 text-sm text-muted">
            {v.unit_name}
            {showTenant && `, ${invoiceTitle(v)}`}
          </p>
        </div>
        <div className="sm:text-right">
          <p className="text-lg font-semibold tabular-nums">
            {partly && <span className="text-sm font-medium text-muted">Sisa </span>}
            {formatRupiah(open ? v.remaining : v.amount)}
          </p>
          {open ? <p className={`text-sm ${v.status === 'telat' ? 'font-semibold text-danger' : 'text-muted'}`}>{dueText(v.due_date)}</p> : <BillingBadge status={v.status} />}
        </div>
        <div className="flex w-full flex-wrap gap-2 md:w-auto">
          {open && <RecordPaymentDialog invoice={v} />}
          {v.status === 'menunggu' && (
            <ButtonLink to="/admin/pembayaran">Periksa bukti</ButtonLink>
          )}
          {remind && (
            <OutLink href={remind} newTab>
              <MessageCircle className="size-4" aria-hidden="true" />
              Ingatkan
            </OutLink>
          )}
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={id}
            onClick={() => setExpanded(!expanded)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-3 text-sm font-semibold text-muted transition-colors hover:bg-surface hover:text-ink"
          >
            Rincian
            <ChevronDown className={`size-4 transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </div>
      {expanded && (
        <div id={id} className="mt-5 border-t border-line pt-5">
          <Details invoice={v} canRemind={remind !== null} />
        </div>
      )}
    </article>
  )
}

function Details({ invoice: v, canRemind }: { invoice: Invoice; canRemind: boolean }) {
  const restore = useCancelInvoice(v.id, 'restore')
  const open = isOpen(v)
  const facts = [
    ['Jumlah tagihan', formatRupiah(v.amount)],
    ['Sudah dibayar', formatRupiah(v.paid)],
    ['Jatuh tempo', formatDate(v.due_date)],
    ['Tempat', `${v.unit_name}, ${v.property_name}`],
  ]
  return (
    <>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="mt-0.5 font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      <PaymentHistory payments={v.payments} actions={(p) => p.status === 'diterima' && <RejectPaymentDialog payment={p} />} />
      {open && !canRemind && (
        <p className="mt-5 text-sm leading-relaxed text-muted">
          Untuk mengirim pengingat lewat WhatsApp, isi dulu nomornya di{' '}
          <Link to={`/admin/penyewa/${v.tenant_id}`} className="rounded font-semibold text-ink underline underline-offset-4">
            data {v.tenant_name}
          </Link>
          .
        </p>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        <ButtonLink to={`/admin/penyewa/${v.tenant_id}`} variant="quiet">
          Buka data penyewa
        </ButtonLink>
        {open && <EditInvoiceDialog invoice={v} />}
        {open && v.paid === 0 && <CancelInvoiceDialog invoice={v} />}
        {v.status === 'dibatalkan' && (
          <button
            type="button"
            disabled={restore.isPending}
            onClick={() => restore.mutate()}
            className="inline-flex min-h-11 items-center gap-2 rounded-control bg-surface px-4 text-sm font-semibold transition-colors hover:bg-line disabled:opacity-60"
          >
            {restore.isPending && <Spinner />}
            Aktifkan lagi
          </button>
        )}
      </div>
      <div className="mt-4 empty:hidden">
        <FormError error={restore.error} />
      </div>
    </>
  )
}
