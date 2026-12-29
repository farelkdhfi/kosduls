import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useChange } from './admin'
import { api, apiPage } from './api'
import { formatRupiah } from './catalog'
import { formatDate, formatPeriod } from './dates'

export type InvoiceStatus = 'belum_bayar' | 'menunggu' | 'telat' | 'lunas' | 'dibatalkan'
export type PaymentStatus = 'menunggu' | 'diterima' | 'ditolak'
export type PaymentMethod = 'transfer' | 'tunai'

export const invoiceStatusLabel: Record<InvoiceStatus, string> = {
  belum_bayar: 'Belum bayar',
  menunggu: 'Menunggu diperiksa',
  telat: 'Telat',
  lunas: 'Lunas',
  dibatalkan: 'Dibatalkan',
}
export const paymentStatusLabel: Record<PaymentStatus, string> = { menunggu: 'Menunggu diperiksa', diterima: 'Diterima', ditolak: 'Ditolak' }

export type Invoice = {
  id: number
  period: string
  amount: number
  due_date: string
  status: InvoiceStatus
  payment_id: number | null
  tenant_id: number
  tenant_name: string
  tenant_phone: string
  unit_name: string
  property_name: string
}

export type Payment = {
  id: number
  method: PaymentMethod
  status: PaymentStatus
  paid_on: string
  created_at: string
  reject_reason: string | null
  receipt_number: string | null
  has_proof: boolean
  period: string
  amount: number
  tenant_name: string
  tenant_phone: string
  unit_name: string
  property_name: string
}

export type TenantInvoice = Pick<Invoice, 'id' | 'period' | 'amount' | 'due_date' | 'status' | 'unit_name' | 'property_name'> & {
  payments: Pick<Payment, 'id' | 'method' | 'status' | 'paid_on' | 'reject_reason' | 'has_proof' | 'created_at'>[]
}
export type BankAccount = { bank_name: string; bank_account_number: string; bank_account_name: string }

export const proofUrl = (paymentId: number) => `/api/v1/payments/${paymentId}/proof`
export const receiptUrl = (paymentId: number) => `/api/v1/payments/${paymentId}/receipt`

const query = (values: Record<string, string>) => new URLSearchParams(Object.entries(values).filter(([, v]) => v)).toString()

export const useInvoices = (status: string, period: string, page: number) =>
  useQuery({
    queryKey: ['admin', 'invoices', status, period, page],
    queryFn: ({ signal }) => apiPage<Invoice>(`/admin/invoices?${query({ status, period, page: String(page) })}`, { signal }),
    placeholderData: keepPreviousData,
  })
export const useSaveInvoice = (id: number) =>
  useChange((body: { amount: number; due_date: string }) => api<void>(`/admin/invoices/${id}`, { method: 'PUT', body }))
export const useCancelInvoice = (id: number, action: 'cancel' | 'restore') =>
  useChange<void, void>(() => api<void>(`/admin/invoices/${id}/${action}`, { method: 'POST' }))
export const useRecordCash = (id: number) =>
  useChange((paid_on: string) => api<{ id: number }>(`/admin/invoices/${id}/cash-payments`, { method: 'POST', body: { paid_on } }))

export const usePayments = (status: string, page: number) =>
  useQuery({
    queryKey: ['admin', 'payments', status, page],
    queryFn: ({ signal }) => apiPage<Payment>(`/admin/payments?${query({ status, page: String(page) })}`, { signal }),
    placeholderData: keepPreviousData,
  })
export const useAcceptPayment = (id: number) => useChange<void, void>(() => api<void>(`/admin/payments/${id}/accept`, { method: 'POST' }))
export const useRejectPayment = (id: number) =>
  useChange((reason: string) => api<void>(`/admin/payments/${id}/reject`, { method: 'POST', body: { reason } }))

export const useMyInvoices = () => useQuery({ queryKey: ['tenant', 'invoices'], queryFn: ({ signal }) => api<TenantInvoice[]>('/tenant/invoices', { signal }) })
export const usePaymentInfo = () =>
  useQuery({ queryKey: ['tenant', 'payment-info'], queryFn: ({ signal }) => api<BankAccount & { whatsapp: string }>('/tenant/payment-info', { signal }) })
export const useSendProof = (invoiceId: number) =>
  useChange(({ proof, paidOn }: { proof: Blob; paidOn: string }) => {
    const body = new FormData()
    body.set('proof', proof)
    body.set('paid_on', paidOn)
    return api<{ id: number }>(`/tenant/invoices/${invoiceId}/payments`, { method: 'POST', body })
  })

export function reminderMessage(invoice: Invoice, bank: BankAccount | undefined, site: string) {
  const when = invoice.status === 'telat' ? `sudah lewat jatuh tempo tanggal ${formatDate(invoice.due_date)}` : `jatuh tempo tanggal ${formatDate(invoice.due_date)}`
  const transfer = bank?.bank_account_number ? `Transfer ke ${bank.bank_name} ${bank.bank_account_number} atas nama ${bank.bank_account_name}, lalu unggah buktinya` : 'Setelah membayar, unggah buktinya'
  return `Halo ${invoice.tenant_name}, tagihan sewa ${invoice.unit_name} ${invoice.property_name} bulan ${formatPeriod(invoice.period)} sebesar ${formatRupiah(invoice.amount)} ${when}.\n\n${transfer} di ${site}/penyewa/tagihan. Kalau sudah membayar, abaikan pesan ini. Terima kasih.`
}
