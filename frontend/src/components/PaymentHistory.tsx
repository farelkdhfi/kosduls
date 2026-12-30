import type { ReactNode } from 'react'
import { methodLabel, proofUrl, receiptUrl, type InvoicePayment } from '../lib/billing'
import { formatRupiah } from '../lib/catalog'
import { formatDate } from '../lib/dates'
import { BillingBadge } from './BillingBadge'

const link = 'flex min-h-11 items-center rounded-control bg-surface px-4 text-sm font-semibold transition-colors hover:bg-line'

/** Riwayat pembayaran satu tagihan. `actions` menambah tombol khusus pemilik. */
export function PaymentHistory({ payments, actions }: { payments: InvoicePayment[]; actions?: (payment: InvoicePayment) => ReactNode }) {
  if (payments.length === 0) return null
  return (
    <ul aria-label="Riwayat pembayaran" className="mt-5 divide-y divide-line border-y border-line">
      {payments.map((p) => (
        <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 py-4">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold">
              {formatRupiah(p.amount)} <BillingBadge status={p.status} />
            </p>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {methodLabel[p.method]}, {formatDate(p.paid_on)}
              {p.note && `. ${p.note}`}
              {p.status === 'ditolak' && p.reject_reason && `. Alasan: ${p.reject_reason}`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {p.has_proof && p.status !== 'ditolak' && (
              <a href={proofUrl(p.id)} target="_blank" rel="noreferrer" className={link}>
                Lihat bukti
              </a>
            )}
            {p.status === 'diterima' && (
              <a href={receiptUrl(p.id)} className={link}>
                Unduh kwitansi
              </a>
            )}
            {actions?.(p)}
          </div>
        </li>
      ))}
    </ul>
  )
}
