import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api, apiPage } from './api'

export type PropertyType = 'kos' | 'kontrakan'
export type OccupantPolicy = 'putra' | 'putri' | 'campur'
export type UnitStatus = 'tersedia' | 'terisi' | 'perbaikan'
export type Facility = { slug: string; name: string }

export type Unit = {
  slug: string
  name: string
  category: string
  monthly_price: number
  size_m2: number | null
  status: UnitStatus
  cover_url: string | null
  facilities: Facility[]
  property: {
    slug: string
    name: string
    type: PropertyType
    occupant_policy: OccupantPolicy
    city: string
    latitude: number | null
    longitude: number | null
  }
}

export type UnitDetail = Omit<Unit, 'property'> & {
  description: string
  photos: { url: string; alt_text: string }[]
  property: Unit['property'] & { description: string; address: string; rules: string[] }
}

export const typeLabel: Record<PropertyType, string> = { kos: 'Kos', kontrakan: 'Kontrakan' }
export const policyLabel: Record<OccupantPolicy, string> = { putra: 'Khusus putra', putri: 'Khusus putri', campur: 'Putra dan putri' }
export const statusLabel: Record<UnitStatus, string> = { tersedia: 'Kosong', terisi: 'Terisi', perbaikan: 'Sedang diperbaiki' }

const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })
export const formatRupiah = (amount: number) => rupiah.format(amount).replace(/\s/g, '')

/** Harga singkat untuk penanda peta: 750rb, 1,25jt. */
export const formatShortPrice = (amount: number) =>
  amount >= 1_000_000
    ? `${(amount / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 2 })}jt`
    : `${(amount / 1000).toLocaleString('id-ID', { maximumFractionDigits: 0 })}rb`

export const useUnits = (query: string) =>
  useQuery({
    queryKey: ['units', query],
    queryFn: ({ signal }) => apiPage<Unit>(`/units?${query}`, { signal }),
    // Hasil lama tetap tampil sampai hasil baru datang, supaya halaman tidak berkedip.
    placeholderData: keepPreviousData,
  })

export const useUnit = (slug: string) =>
  useQuery({
    queryKey: ['unit', slug],
    queryFn: ({ signal }) => api<UnitDetail>(`/units/${encodeURIComponent(slug)}`, { signal }),
  })

/** Tempat gambar di beranda yang bisa diganti pemilik. */
export type SiteSlot = 'utama' | 'kos' | 'kontrakan'
export type Site = { whatsapp: string; images?: Partial<Record<SiteSlot, string | null>> }

/** Pengaturan pemilik yang boleh dilihat pengunjung. */
export const useSite = () => useQuery({ queryKey: ['site'], queryFn: ({ signal }) => api<Site>('/site', { signal }) })

export const useFacilities = () =>
  useQuery({
    queryKey: ['facilities'],
    queryFn: ({ signal }) => api<Facility[]>('/facilities', { signal }),
    staleTime: Infinity,
  })
