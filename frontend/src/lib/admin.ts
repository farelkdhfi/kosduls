import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './api'
import type { Facility, OccupantPolicy, PropertyType, UnitStatus } from './catalog'
import { showToast, type ToastInput } from './toast'

export type Photo = { id: number; url: string }

export type PropertySummary = {
  id: number
  name: string
  type: PropertyType
  city: string
  is_published: boolean
  unit_count: number
  occupied_count: number
  cover_url: string | null
}

export type PropertyInput = {
  type: PropertyType
  name: string
  description: string
  occupant_policy: OccupantPolicy
  address: string
  city: string
  latitude: number | null
  longitude: number | null
  rules: string[]
  is_published: boolean
}

export type UnitInput = {
  name: string
  category: string
  description: string
  monthly_price: number
  size_m2: number | null
  under_maintenance: boolean
  facilities: string[]
}

export type AdminUnit = Omit<UnitInput, 'facilities'> & { id: number; slug: string; status: UnitStatus; facilities: Facility[]; photos: Photo[] }
export type AdminProperty = PropertyInput & { id: number; slug: string; photos: Photo[]; units: AdminUnit[] }

export type Occupancy = UnitStatus | 'gratis'
export type UnitOverview = {
  id: number
  name: string
  category: string
  monthly_price: number
  status: Occupancy
  is_published: boolean
  property_id: number
  property_name: string
  property_type: PropertyType
  occupant: {
    lease_id: number
    tenant_id: number
    name: string
    phone: string
    monthly_rent: number
    due_day: number
    start_date: string
    next_due: string | null
    arrears: number
  } | null
}

export const useUnitsOverview = () =>
  useQuery({ queryKey: ['admin', 'units-overview'], queryFn: ({ signal }) => api<UnitOverview[]>('/admin/units', { signal }) })

/** Sebutan yang dipakai pemilik: kos punya kamar, kontrakan punya rumah. */
export const unitWord = (type: PropertyType) => (type === 'kos' ? 'kamar' : 'rumah')

/** "Kamar 2" sebelum "Kamar 10". */
export const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'id', { numeric: true })

export const useProperties = () =>
  useQuery({ queryKey: ['admin', 'properties'], queryFn: ({ signal }) => api<PropertySummary[]>('/admin/properties', { signal }) })

export const useProperty = (id: string) =>
  useQuery({
    queryKey: ['admin', 'property', id],
    queryFn: ({ signal }) => api<AdminProperty>(`/admin/properties/${encodeURIComponent(id)}`, { signal }),
  })

type Saved<Input, Output> = string | ((input: Input, output: Output) => string | ToastInput | null)

/** Setelah data berubah, pemilik diberi tahu, lalu halamannya dan katalog publik sama-sama dimuat ulang. */
export function useChange<Input, Output>(mutationFn: (input: Input) => Promise<Output>, saved?: Saved<Input, Output>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: (output, input) => {
      const message = typeof saved === 'function' ? saved(input, output) : saved
      if (message) showToast(message)
      for (const key of ['admin', 'units', 'unit', 'site', 'tenant']) void client.invalidateQueries({ queryKey: [key] })
    },
  })
}

export const useSaveProperty = (id?: string) =>
  useChange(
    (body: PropertyInput) => api<{ id: number }>(id ? `/admin/properties/${id}` : '/admin/properties', { method: id ? 'PUT' : 'POST', body }),
    ({ name }) => (id ? `Perubahan ${name} sudah tersimpan` : `${name} sudah ditambahkan`),
  )

/** Menampilkan atau menyembunyikan properti tanpa membuka formulirnya. */
export const usePublish = (p: AdminProperty) =>
  useChange(
    (is_published: boolean) => {
      const { type, name, description, occupant_policy, address, city, latitude, longitude, rules } = p
      const body: PropertyInput = { type, name, description, occupant_policy, address, city, latitude, longitude, rules, is_published }
      return api<{ id: number }>(`/admin/properties/${p.id}`, { method: 'PUT', body })
    },
    (shown) => (shown ? { text: `${p.name} sekarang tampil di website`, action: { label: 'Lihat', to: '/cari' } } : `${p.name} disembunyikan dari website`),
  )

export const useSaveUnit = (propertyId: string, unitId?: string) =>
  useChange(
    (body: UnitInput) => api<{ id: number }>(unitId ? `/admin/units/${unitId}` : `/admin/properties/${propertyId}/units`, { method: unitId ? 'PUT' : 'POST', body }),
    ({ name }) => (unitId ? `Perubahan ${name} sudah tersimpan` : `${name} sudah ditambahkan`),
  )

/** `path` misalnya `/admin/units/3`. */
export const useRemove = (saved?: string) => useChange((path: string) => api<void>(path, { method: 'DELETE' }), saved)

export const useSetCover = () => useChange((photoId: number) => api<void>(`/admin/photos/${photoId}/cover`, { method: 'POST' }), 'Foto sampul sudah diganti')

/** POST menambah foto, PUT mengganti yang sudah ada. */
export const useSendPhoto = () =>
  useChange(({ method, path, file }: { method: 'POST' | 'PUT'; path: string; file: Blob }) => {
    const body = new FormData()
    body.set('photo', file)
    return api<Photo | undefined>(path, { method, body })
  }, ({ method }) => (method === 'PUT' ? 'Gambar sudah diganti' : 'Foto sudah ditambahkan'))
