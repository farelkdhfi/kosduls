import type { Invoice } from '../lib/billing'
import { formatRupiah } from '../lib/catalog'
import { formatDate } from '../lib/dates'

/** Jumlah yang masih harus dibayar ditonjolkan kalau sudah ada yang masuk. */
export function InvoiceAmount({ invoice: v }: { invoice: Invoice }) {
  const partly = v.paid > 0 && v.remaining > 0
  return (
    <>
      <p className="mt-4 text-2xl font-semibold tracking-tight">{partly ? `Sisa ${formatRupiah(v.remaining)}` : formatRupiah(v.amount)}</p>
      <p className="mt-1 text-sm text-muted">
        {partly && `Sudah dibayar ${formatRupiah(v.paid)} dari ${formatRupiah(v.amount)}. `}
        Jatuh tempo {formatDate(v.due_date)}
      </p>
    </>
  )
}
