import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { useChange } from './admin'
import { api, apiPage } from './api'
import type { BankAccount } from './billing'
import type { PropertyType } from './catalog'
import type { ToastInput } from './toast'

export type Settings = BankAccount & { whatsapp: string; default_due_day: number | null; default_deposit: number; invoice_lead_days: number }

export const useSettings = () => useQuery({ queryKey: ['admin', 'settings'], queryFn: ({ signal }) => api<Settings>('/admin/settings', { signal }) })
export const useSaveSettings = () => useChange((body: Settings) => api<void>('/admin/settings', { method: 'PUT', body }), 'Pengaturan sudah tersimpan')

export type InquiryType = 'survei' | 'booking'
export type InquiryStatus = 'baru' | 'diproses' | 'diterima' | 'ditolak'
export type Inquiry = {
  id: number
  type: InquiryType
  status: InquiryStatus
  name: string
  phone: string
  preferred_date: string
  message: string
  owner_note: string
  created_at: string
  unit_id: number
  unit_name: string
  property_name: string
}

export const inquiryTypeLabel: Record<InquiryType, string> = { survei: 'Survei', booking: 'Booking' }
export const inquiryStatusLabel: Record<InquiryStatus, string> = { baru: 'Baru', diproses: 'Diproses', diterima: 'Diterima', ditolak: 'Ditolak' }

export type InquiryInput = { unit_slug: string; type: InquiryType; name: string; phone: string; preferred_date: string; message: string }
export const useSendInquiry = () => useMutation({ mutationFn: (body: InquiryInput) => api<unknown>('/inquiries', { method: 'POST', body }) })

export const useInquiries = (status: string, page: number) =>
  useQuery({
    queryKey: ['admin', 'inquiries', status, page],
    queryFn: ({ signal }) => apiPage<Inquiry>(`/admin/inquiries?${new URLSearchParams({ ...(status && { status }), page: String(page) })}`, { signal }),
    placeholderData: keepPreviousData,
  })

type InquiryChange = { status: InquiryStatus; owner_note: string }
export const useUpdateInquiry = (id: number, saved?: (change: InquiryChange) => string | ToastInput | null) =>
  useChange((body: InquiryChange) => api<void>(`/admin/inquiries/${id}`, { method: 'PATCH', body }), saved)

export type TenantSummary = { id: number; name: string; email: string; phone: string; is_active: boolean; living_in: string }
export type Lease = {
  id: number
  start_date: string
  end_date: string | null
  monthly_rent: number
  deposit: number
  due_day: number
  is_active: boolean
  unit_name: string
  property_id: number
  property_name: string
}
export type Tenant = Omit<TenantSummary, 'living_in'> & { has_logged_in: boolean; leases: Lease[] }
export type TenantInput = { name: string; email: string; phone: string }

export const useTenants = () => useQuery({ queryKey: ['admin', 'tenants'], queryFn: ({ signal }) => api<TenantSummary[]>('/admin/tenants', { signal }) })
export const useTenant = (id: string) =>
  useQuery({ queryKey: ['admin', 'tenant', id], queryFn: ({ signal }) => api<Tenant>(`/admin/tenants/${encodeURIComponent(id)}`, { signal }) })
export const useAddTenant = () =>
  useChange((body: TenantInput) => api<{ id: number; temporary_password: string | null }>('/admin/tenants', { method: 'POST', body }))
export const useSaveTenant = (id: number) =>
  useChange((body: TenantInput & { is_active: boolean }) => api<void>(`/admin/tenants/${id}`, { method: 'PUT', body }), ({ name }) => `Data ${name} sudah tersimpan`)
export const useResetPassword = (id: number) =>
  useChange<void, { temporary_password: string }>(() => api<{ temporary_password: string }>(`/admin/tenants/${id}/reset-password`, { method: 'POST' }))

export type AvailableUnit = { id: number; name: string; property_name: string; property_type: PropertyType; monthly_price: number }
export const useAvailableUnits = () =>
  useQuery({ queryKey: ['admin', 'available-units'], queryFn: ({ signal }) => api<AvailableUnit[]>('/admin/available-units', { signal }) })

export type LeaseInput = { tenant_id: number; unit_id: number; start_date: string; billing_start: string; monthly_rent: number; deposit: number; due_day: number }
/** Kosongkan `saved` kalau halamannya sudah punya tampilan berhasil sendiri. */
export const useStartLease = (saved = 'Sewa sudah dimulai') => useChange((body: LeaseInput) => api<{ id: number }>('/admin/leases', { method: 'POST', body }), saved)
export const useSaveLease = (id: number) =>
  useChange(
    (body: Pick<LeaseInput, 'monthly_rent' | 'deposit' | 'due_day'>) => api<void>(`/admin/leases/${id}`, { method: 'PUT', body }),
    'Perubahan sewa sudah tersimpan, berlaku untuk tagihan berikutnya',
  )
export const useEndLease = (id: number) => useChange((end_date: string) => api<void>(`/admin/leases/${id}/end`, { method: 'POST', body: { end_date } }), 'Sewa sudah diakhiri, tempatnya kembali kosong')
