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
const openStatuses: InvoiceStatus[] = ['menunggu', 'telat', 'sebagian', 'belum_bayar']

/** Semua tagihan yang belum lunas, dari jatuh tempo paling awal. API menyaring satu status per permintaan. */
export const useOpenInvoices = (filter: { period?: string; type?: string; q?: string } = {}) => {
  const search = query({ period: '', type: '', q: '', ...filter })
  return useQuery({
    queryKey: ['admin', 'invoices', 'open', search],
    queryFn: async ({ signal }) => {
      const lists = await Promise.all(openStatuses.map((status) => everyPage(status, search, signal)))
      // Tagihan telat yang sudah dibayar sebagian ada di dua daftar.
      const unique = new Map(lists.flat().map((v) => [v.id, v]))
      return [...unique.values()].sort((a, b) => a.due_date.localeCompare(b.due_date) || a.unit_name.localeCompare(b.unit_name, 'id', { numeric: true }))
    },
    placeholderData: keepPreviousData,
  })
}

async function everyPage(status: InvoiceStatus, search: string, signal: AbortSignal) {
  const found: Invoice[] = []
  for (let page = 1; ; page++) {
    const { data, meta } = await apiPage<Invoice>(`/admin/invoices?${[`status=${status}`, search, `page=${page}`].filter(Boolean).join('&')}`, { signal })
    found.push(...data)
    if (data.length === 0 || page * meta.per_page >= meta.total) return found
  }
}

export type InvoiceInput = { lease_id: number; description: string; amount: number; due_date: string }
export const useAddInvoice = () => useChange((body: InvoiceInput) => api<{ id: number }>('/admin/invoices', { method: 'POST', body }), ({ description }) => `Tagihan ${description} sudah ditambahkan`)
export const useSaveInvoice = (id: number) =>
  useChange((body: { amount: number; due_date: string }) => api<void>(`/admin/invoices/${id}`, { method: 'PUT', body }), 'Tagihan sudah diubah')
export const useCancelInvoice = (id: number, action: 'cancel' | 'restore') =>
  useChange<void, void>(() => api<void>(`/admin/invoices/${id}/${action}`, { method: 'POST' }), action === 'cancel' ? 'Tagihan sudah dibatalkan' : 'Tagihan sudah aktif lagi')
export type PaymentInput = { method: PaymentMethod; amount: number; paid_on: string; note: string }
export const useRecordPayment = (invoiceId: number) =>
  useChange(
    (body: PaymentInput) => api<{ id: number }>(`/admin/invoices/${invoiceId}/payments`, { method: 'POST', body }),
    ({ amount }, { id }) => ({ text: `Pembayaran ${formatRupiah(amount)} dicatat`, action: { label: 'Kwitansi', href: receiptUrl(id) } }),
  )

export const usePayments = (status: string, type: string, page: number) => {
  const search = query({ status, type, page: String(page) })
  return useQuery({
    queryKey: ['admin', 'payments', search],
    queryFn: ({ signal }) => apiPage<Payment>(`/admin/payments?${search}`, { signal }),
    placeholderData: keepPreviousData,
  })
}
export const useAcceptPayment = (id: number) =>
  useChange((body: { amount: number; note: string }) => api<void>(`/admin/payments/${id}/accept`, { method: 'POST', body }), ({ amount }) => ({
    text: `Pembayaran ${formatRupiah(amount)} diterima`,
    action: { label: 'Kwitansi', href: receiptUrl(id) },
  }))
export const useRejectPayment = (id: number, wasAccepted = false) =>
  useChange((reason: string) => api<void>(`/admin/payments/${id}/reject`, { method: 'POST', body: { reason } }), wasAccepted ? 'Pembayaran sudah dibatalkan' : 'Bukti bayar sudah ditolak')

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
  }, 'Bukti sudah terkirim, tunggu diperiksa pemilik')

export function reminderMessage(invoice: Invoice, bank: BankAccount | undefined, site: string) {
  const what = invoice.description ? `tagihan ${invoice.description} untuk ${invoice.unit_name}` : `tagihan sewa ${invoice.unit_name} ${invoice.property_name} bulan ${formatPeriod(invoice.period)}`
  const amount = invoice.paid > 0 ? `masih tersisa ${formatRupiah(invoice.remaining)}` : `sebesar ${formatRupiah(invoice.amount)}`
  const when = invoice.status === 'telat' ? `sudah lewat jatuh tempo tanggal ${formatDate(invoice.due_date)}` : `jatuh tempo tanggal ${formatDate(invoice.due_date)}`
  const transfer = bank?.bank_account_number ? `Transfer ke ${bank.bank_name} ${bank.bank_account_number} atas nama ${bank.bank_account_name}` : ''
  const upload = invoice.tenant_has_account ? `${transfer ? 'lalu' : 'Setelah membayar,'} unggah buktinya di ${site}/penyewa/tagihan` : transfer && 'lalu kirim buktinya ke nomor ini'
  const how = [transfer, upload].filter(Boolean).join(', ')
  return [`Halo ${invoice.tenant_name}, ${what} ${amount} ${when}.`, `${how && `${how}. `}Kalau sudah membayar, abaikan pesan ini. Terima kasih.`].join('\n\n')
}
