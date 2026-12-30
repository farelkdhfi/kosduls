import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useChange } from './admin'
import { api, apiPage } from './api'
import type { ToastInput } from './toast'

export type ComplaintStatus = 'baru' | 'dikerjakan' | 'selesai'
export const complaintStatusLabel: Record<ComplaintStatus, string> = { baru: 'Baru', dikerjakan: 'Sedang dikerjakan', selesai: 'Selesai' }

export type Complaint = {
  id: number
  title: string
  description: string
  status: ComplaintStatus
  owner_note: string
  has_photo: boolean
  created_at: string
  updated_at: string
  unit_name: string
  property_name: string
}
export type AdminComplaint = Complaint & { tenant_id: number; tenant_name: string; tenant_phone: string }

export const complaintPhotoUrl = (id: number) => `/api/v1/complaints/${id}/photo`

export const useMyComplaints = () => useQuery({ queryKey: ['tenant', 'complaints'], queryFn: ({ signal }) => api<Complaint[]>('/tenant/complaints', { signal }) })
export const useSendComplaint = () =>
  useChange((input: { leaseId: string; title: string; description: string; photo: Blob | null }) => {
    const body = new FormData()
    body.set('lease_id', input.leaseId)
    body.set('title', input.title)
    body.set('description', input.description)
    if (input.photo) body.set('photo', input.photo)
    return api<{ id: number }>('/tenant/complaints', { method: 'POST', body })
  }, 'Keluhan sudah terkirim ke pemilik')

export const useComplaints = (status: string, page: number) =>
  useQuery({
    queryKey: ['admin', 'complaints', status, page],
    queryFn: ({ signal }) => apiPage<AdminComplaint>(`/admin/complaints?${new URLSearchParams({ ...(status && { status }), page: String(page) })}`, { signal }),
    placeholderData: keepPreviousData,
  })
type ComplaintChange = { status: ComplaintStatus; owner_note: string }
export const useUpdateComplaint = (id: number, saved?: (change: ComplaintChange) => string | ToastInput | null) =>
  useChange((body: ComplaintChange) => api<void>(`/admin/complaints/${id}`, { method: 'PATCH', body }), saved)

export type MyLease = {
  id: number
  start_date: string
  monthly_rent: number
  deposit: number
  due_day: number
  unit_name: string
  property_name: string
  address: string
  city: string
  latitude: number | null
  longitude: number | null
  rules: string[]
}
export const useMyLeases = () => useQuery({ queryKey: ['tenant', 'leases'], queryFn: ({ signal }) => api<MyLease[]>('/tenant/leases', { signal }) })
