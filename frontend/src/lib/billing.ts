import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useChange } from './admin'
import { api, apiPage } from './api'
import { formatRupiah } from './catalog'
import { formatDate, formatPeriod } from './dates'

export type InvoiceStatus = 'belum_bayar' | 'sebagian' | 'menunggu' | 'telat' | 'lunas' | 'dibatalkan'
export type PaymentStatus = 'menunggu' | 'diterima' | 'ditolak'
export type PaymentMethod = 'transfer' | 'tunai'

export const invoiceStatusLabel: Record<InvoiceStatus, string> = {
  belum_bayar: 'Belum bayar',
  sebagian: 'Bayar sebagian',
  menunggu: 'Menunggu diperiksa',
  telat: 'Telat',
  lunas: 'Lunas',
  dibatalkan: 'Dibatalkan',
}
export const paymentStatusLabel: Record<PaymentStatus, string> = { menunggu: 'Menunggu diperiksa', diterima: 'Diterima', ditolak: 'Ditolak' }
export const methodLabel: Record<PaymentMethod, string> = { transfer: 'Transfer', tunai: 'Tunai' }

export type InvoicePayment = {
  id: number
  method: PaymentMethod
  status: PaymentStatus
  amount: number
  note: string
  paid_on: string
  created_at: string
  reject_reason: string | null
  has_proof: boolean
}

export type Invoice = {
  id: number
  period: string
  /** Kosong untuk tagihan sewa bulanan. */
  description: string
  amount: number
  paid: number
  remaining: number
  due_date: string
  status: InvoiceStatus
  tenant_id: number
  tenant_name: string
  tenant_phone: string
  tenant_has_account: boolean
  unit_name: string
  property_name: string
  payments: InvoicePayment[]
}

export type Payment = InvoicePayment & {
  receipt_number: string | null
  invoice_id: number
  period: string
  description: string
  invoice_amount: number
  remaining: number
  tenant_name: string
  tenant_phone: string
  unit_name: string
  property_name: string
}
export type BankAccount = { bank_name: string; bank_account_number: string; bank_account_name: string }

export const invoiceTitle = (v: Pick<Invoice, 'description' | 'period'>) => v.description || `Sewa ${formatPeriod(v.period)}`
/** Masih bisa dibayar, dan tidak ada bukti yang sedang diperiksa. */
export const isOpen = (v: Pick<Invoice, 'status'>) => ['belum_bayar', 'sebagian', 'telat'].includes(v.status)

export const proofUrl = (paymentId: number) => `/api/v1/payments/${paymentId}/proof`
export const receiptUrl = (paymentId: number) => `/api/v1/payments/${paymentId}/receipt`

const query = (values: Record<string, string>) => new URLSearchParams(Object.entries(values).filter(([, v]) => v)).toString()

export type InvoiceFilter = { status: string; period: string; type: string; q: string; page: number }
export const useInvoices = ({ page, ...filter }: InvoiceFilter) => {
  const search = query({ ...filter, page: String(page) })
  return useQuery({
    queryKey: ['admin', 'invoices', search],
    queryFn: ({ signal }) => apiPage<Invoice>(`/admin/invoices?${search}`, { signal }),
    placeholderData: keepPreviousData,
  })
}
export type InvoiceInput = { lease_id: number; description: string; amount: number; due_date: string }
export const useAddInvoice = () => useChange((body: InvoiceInput) => api<{ id: number }>('/admin/invoices', { method: 'POST', body }))
export const useSaveInvoice = (id: number) =>
  useChange((body: { amount: number; due_date: string }) => api<void>(`/admin/invoices/${id}`, { method: 'PUT', body }))
export const useCancelInvoice = (id: number, action: 'cancel' | 'restore') =>
  useChange<void, void>(() => api<void>(`/admin/invoices/${id}/${action}`, { method: 'POST' }))
export type PaymentInput = { method: PaymentMethod; amount: number; paid_on: string; note: string }
export const useRecordPayment = (invoiceId: number) =>
  useChange((body: PaymentInput) => api<{ id: number }>(`/admin/invoices/${invoiceId}/payments`, { method: 'POST', body }))

export const usePayments = (status: string, type: string, page: number) => {
  const search = query({ status, type, page: String(page) })
  return useQuery({
    queryKey: ['admin', 'payments', search],
    queryFn: ({ signal }) => apiPage<Payment>(`/admin/payments?${search}`, { signal }),
    placeholderData: keepPreviousData,
  })
}
export const useAcceptPayment = (id: number) =>
  useChange((body: { amount: number; note: string }) => api<void>(`/admin/payments/${id}/accept`, { method: 'POST', body }))
export const useRejectPayment = (id: number) =>
  useChange((reason: string) => api<void>(`/admin/payments/${id}/reject`, { method: 'POST', body: { reason } }))

export const useMyInvoices = () => useQuery({ queryKey: ['tenant', 'invoices'], queryFn: ({ signal }) => api<Invoice[]>('/tenant/invoices', { signal }) })
export const usePaymentInfo = () =>
  useQuery({ queryKey: ['tenant', 'payment-info'], queryFn: ({ signal }) => api<BankAccount & { whatsapp: string }>('/tenant/payment-info', { signal }) })
export const useSendProof = (invoiceId: number) =>
  useChange(({ proof, paidOn, amount }: { proof: Blob; paidOn: string; amount: number }) => {
    const body = new FormData()
    body.set('proof', proof)
    body.set('paid_on', paidOn)
    body.set('amount', String(amount))
    return api<{ id: number }>(`/tenant/invoices/${invoiceId}/payments`, { method: 'POST', body })
  })

export function reminderMessage(invoice: Invoice, bank: BankAccount | undefined, site: string) {
  const what = invoice.description ? `tagihan ${invoice.description} untuk ${invoice.unit_name}` : `tagihan sewa ${invoice.unit_name} ${invoice.property_name} bulan ${formatPeriod(invoice.period)}`
  const amount = invoice.paid > 0 ? `masih tersisa ${formatRupiah(invoice.remaining)}` : `sebesar ${formatRupiah(invoice.amount)}`
  const when = invoice.status === 'telat' ? `sudah lewat jatuh tempo tanggal ${formatDate(invoice.due_date)}` : `jatuh tempo tanggal ${formatDate(invoice.due_date)}`
  const transfer = bank?.bank_account_number ? `Transfer ke ${bank.bank_name} ${bank.bank_account_number} atas nama ${bank.bank_account_name}` : ''
  const upload = invoice.tenant_has_account ? `${transfer ? 'lalu' : 'Setelah membayar,'} unggah buktinya di ${site}/penyewa/tagihan` : transfer && 'lalu kirim buktinya ke nomor ini'
  const how = [transfer, upload].filter(Boolean).join(', ')
  return [`Halo ${invoice.tenant_name}, ${what} ${amount} ${when}.`, `${how && `${how}. `}Kalau sudah membayar, abaikan pesan ini. Terima kasih.`].join('\n\n')
}
