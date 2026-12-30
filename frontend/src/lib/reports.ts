import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useChange } from './admin'
import { api, apiPage } from './api'
import { formatRupiah, type PropertyType } from './catalog'

export type Figures = { billed: number; income: number; remaining: number; expenses: number }
/** Angka satu bulan per kelompok. "umum" hanya berisi pengeluaran tanpa properti. */
export type ReportMonth = { month: string; kos: Figures; kontrakan: Figures; umum: Figures }
export type MonthTotal = { month: string; income: number; expenses: number }

const none: Figures = { billed: 0, income: 0, remaining: 0, expenses: 0 }
export const addFigures = (...all: Figures[]) =>
  all.reduce((a, b) => ({ billed: a.billed + b.billed, income: a.income + b.income, remaining: a.remaining + b.remaining, expenses: a.expenses + b.expenses }), none)
export const monthTotal = (m: ReportMonth) => addFigures(m.kos, m.kontrakan, m.umum)
export const toMonthTotals = (months: ReportMonth[]): MonthTotal[] => months.map((m) => ({ month: m.month, ...monthTotal(m) }))

export type Summary = {
  units: number
  occupied: number
  maintenance: number
  overdue_count: number
  overdue_amount: number
  pending_payments: number
  new_inquiries: number
  new_complaints: number
  months: ReportMonth[]
}
export const useSummary = (enabled = true) => useQuery({ queryKey: ['admin', 'summary'], queryFn: ({ signal }) => api<Summary>('/admin/summary', { signal }), enabled })

export type UnitReport = { id: number; name: string; category: string; property_name: string; property_type: PropertyType; billed: number; income: number; remaining: number }
export type Report = { months: ReportMonth[]; units: UnitReport[] }
/** `from` dan `to` berbentuk YYYY-MM-DD. */
export type ReportFilter = { from: string; to: string; type: string; propertyId: string }
const reportQuery = ({ from, to, type, propertyId }: ReportFilter) =>
  new URLSearchParams({ from, to, ...(type && { type }), ...(propertyId && { property_id: propertyId }) }).toString()
export const exportUrl = (filter: ReportFilter, split: boolean) => `/api/v1/admin/reports/export?${reportQuery(filter)}${split ? '&split=1' : ''}`
export const useReport = (filter: ReportFilter, enabled: boolean) =>
  useQuery({
    queryKey: ['admin', 'report', reportQuery(filter)],
    queryFn: ({ signal }) => api<Report>(`/admin/reports?${reportQuery(filter)}`, { signal }),
    placeholderData: keepPreviousData,
    enabled,
  })

export type ExpenseInput = { property_id: number | null; category: string; description: string; amount: number; spent_on: string }
export type Expense = ExpenseInput & { id: number; property_name: string }
export const useExpenses = (month: string, type: string, page: number) =>
  useQuery({
    queryKey: ['admin', 'expenses', month, type, page],
    queryFn: ({ signal }) => apiPage<Expense>(`/admin/expenses?${new URLSearchParams({ ...(month && { month }), ...(type && { type }), page: String(page) })}`, { signal }),
    placeholderData: keepPreviousData,
  })
export const useSaveExpense = (id?: number) =>
  useChange(
    (body: ExpenseInput) => api<unknown>(id ? `/admin/expenses/${id}` : '/admin/expenses', { method: id ? 'PUT' : 'POST', body }),
    ({ category, amount }) => `Pengeluaran ${category} ${formatRupiah(amount)} sudah tersimpan`,
  )

export type Activity = { id: number; action: string; entity_type: string; actor_name: string; subject: string; created_at: string }
export const useActivity = (page: number) =>
  useQuery({
    queryKey: ['admin', 'activity', page],
    queryFn: ({ signal }) => apiPage<Activity>(`/admin/activity?page=${page}`, { signal }),
    placeholderData: keepPreviousData,
  })

const verbs: Record<string, string> = {
  'create property': 'menambah properti',
  'update property': 'mengubah properti',
  'delete property': 'menghapus properti',
  'add_photo property': 'menambah foto properti',
  'create unit': 'menambah hunian',
  'update unit': 'mengubah hunian',
  'delete unit': 'menghapus hunian',
  'add_photo unit': 'menambah foto hunian',
  'update photo': 'mengganti satu foto',
  'delete photo': 'menghapus satu foto',
  'update site_image': 'mengganti gambar beranda',
  'reset site_image': 'mengembalikan gambar beranda ke ilustrasi bawaan',
  'update settings': 'mengubah pengaturan',
  'baru inquiry': 'mengembalikan permintaan menjadi baru dari',
  'diproses inquiry': 'memproses permintaan dari',
  'diterima inquiry': 'menerima permintaan dari',
  'ditolak inquiry': 'menolak permintaan dari',
  'create tenant': 'menambah penyewa',
  'update tenant': 'mengubah data penyewa',
  'reset_password tenant': 'membuat password awal baru untuk',
  'create lease': 'memulai sewa',
  'update lease': 'mengubah sewa',
  'end lease': 'mengakhiri sewa',
  'create invoice': 'menambah tagihan',
  'update invoice': 'mengubah tagihan',
  'cancel invoice': 'membatalkan tagihan',
  'restore invoice': 'mengaktifkan lagi tagihan',
  'submit payment': 'mengirim bukti bayar untuk tagihan',
  'record payment': 'mencatat pembayaran tagihan',
  'cash payment': 'mencatat bayar tunai untuk tagihan',
  'accept payment': 'menerima pembayaran tagihan',
  'reject payment': 'menolak pembayaran tagihan',
  'create complaint': 'melaporkan keluhan',
  'reply complaint': 'membalas keluhan',
  'baru complaint': 'mengembalikan status menjadi baru untuk keluhan',
  'dikerjakan complaint': 'mulai mengerjakan keluhan',
  'selesai complaint': 'menyelesaikan keluhan',
  'create expense': 'mencatat pengeluaran',
  'update expense': 'mengubah pengeluaran',
  'delete expense': 'menghapus pengeluaran',
}

/** "menerima pembayaran tagihan Sari, 01-2027" */
export const describeActivity = (a: Activity) => [verbs[`${a.action} ${a.entity_type}`] ?? `mengubah data (${a.entity_type})`, a.subject].filter(Boolean).join(' ')

/** Batas atas sumbu yang bulat dan sedikit di atas nilai terbesar, dibagi empat garis. */
export function axisTop(largest: number) {
  if (largest <= 0) return 1_000_000
  const step = largest / 4
  const size = 10 ** Math.floor(Math.log10(step))
  const nice = [1, 2, 2.5, 5, 10].find((n) => n * size >= step)!
  return nice * size * 4
}
