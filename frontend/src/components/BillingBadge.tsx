import { invoiceStatusLabel, paymentStatusLabel, type InvoiceStatus, type PaymentStatus } from '../lib/billing'

const styles: Record<InvoiceStatus | PaymentStatus, string> = {
  belum_bayar: 'bg-surface text-ink',
  sebagian: 'bg-sky-soft text-sky-deep',
  menunggu: 'bg-sky-soft text-sky-deep',
  telat: 'bg-danger-soft text-danger',
  lunas: 'bg-ink text-white',
  dibatalkan: 'bg-surface text-muted line-through',
  diterima: 'bg-ink text-white',
  ditolak: 'bg-danger-soft text-danger',
}
const labels: Record<string, string> = { ...paymentStatusLabel, ...invoiceStatusLabel }

export function BillingBadge({ status }: { status: InvoiceStatus | PaymentStatus }) {
  return <span className={`inline-block rounded-lg px-2.5 py-1 text-sm font-semibold ${styles[status]}`}>{labels[status]}</span>
}
