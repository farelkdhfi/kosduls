import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Unit } from '../lib/catalog'
import { groupByProperty } from '../lib/mapGroups'
import { createQueryClient } from '../lib/queryClient'
import { routes } from '../routes'

const unit = (slug: string, change: Partial<Unit> = {}): Unit => ({
  slug, name: slug, category: '', monthly_price: 750000, size_m2: 9, status: 'tersedia', cover_url: null, facilities: [{ slug: 'ac', name: 'AC' }],
  property: { slug: 'melati', name: 'Kos Melati', type: 'kos', occupant_policy: 'putri', city: 'Tasikmalaya', latitude: -7.3, longitude: 108.2 },
  ...change,
})

let reply: (url: URL) => { status?: number; body: unknown }
const requests: string[] = []

beforeEach(() => {
  requests.length = 0
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('fetch', vi.fn(async (path: string) => {
    const url = new URL(path, 'http://x')
    if (url.pathname.endsWith('/facilities')) return Response.json({ data: [{ slug: 'ac', name: 'AC' }, { slug: 'wifi', name: 'Wi-Fi' }] })
    requests.push(url.pathname.replace('/api/v1', '') + url.search)
    const { status = 200, body } = reply(url)
    return Response.json(body, { status })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const list = (units: Unit[], total = units.length) => ({ body: { data: units, meta: { page: 1, per_page: 12, total } } })

const open = (path: string) => {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<QueryClientProvider client={createQueryClient()}><RouterProvider router={router} /></QueryClientProvider>)
  return router
}

it('filter dari alamat dikirim ke API dan hasilnya tampil', async () => {
  reply = () => list([unit('kamar-1'), unit('kamar-2', { status: 'terisi' })])
  open('/cari?tipe=kos&tersedia=ya')
  expect((await screen.findByRole('link', { name: 'kamar-1, Kos Melati' })).getAttribute('href')).toBe('/hunian/kamar-1')
  expect(screen.getByText('Terisi')).toBeTruthy()
  expect(screen.getByText('2 hunian')).toBeTruthy()
  expect(requests[0]).toBe('/units?type=kos&available=true&page=1&per_page=12')
})

it('mengubah filter memperbarui alamat dan kembali ke halaman 1', async () => {
  reply = () => list([unit('kamar-1')], 30)
  const router = open('/cari?hal=2')
  await userEvent.click(await screen.findByRole('checkbox', { name: 'Wi-Fi' }))
  expect(router.state.location.search).toBe('?fasilitas=wifi')
  const min = screen.getByLabelText(/Terendah/)
  await userEvent.type(min, '500000{Enter}')
  expect(router.state.location.search).toBe('?min=500000&fasilitas=wifi')
})

it('hasil kosong menawarkan hapus filter', async () => {
  reply = () => list([])
  const router = open('/cari?q=tidakada')
  await screen.findByText('Belum ada yang cocok')
  await userEvent.click(screen.getByRole('button', { name: 'Hapus semua filter' }))
  expect(router.state.location.search).toBe('')
})

it('filter yang ditolak backend dijelaskan', async () => {
  reply = () => ({ status: 422, body: { error: { code: 'invalid_input', message: 'x', fields: { min_price: 'Harga terendah melebihi harga tertinggi.' } } } })
  open('/cari?min=900000&maks=100000')
  expect(await screen.findByText('Harga terendah melebihi harga tertinggi.')).toBeTruthy()
  expect(requests).toHaveLength(1)
})

it('hunian yang tidak ada menampilkan jalan keluar', async () => {
  reply = () => ({ status: 404, body: { error: { code: 'unit_not_found', message: 'Tidak ada.' } } })
  open('/hunian/tidak-ada')
  expect(await screen.findByRole('heading', { name: 'Hunian tidak ditemukan' })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Cari hunian lain' })).toBeTruthy()
})

it('detail hunian yang terisi mengarahkan ke yang masih kosong', async () => {
  const u = unit('kamar-1', { status: 'terisi' })
  reply = () => ({ body: { data: { ...u, description: 'Dekat dapur', photos: [], property: { ...u.property, latitude: null, longitude: null, description: '', address: 'Jl. A', rules: ['Tamu lapor'] } } } })
  open('/hunian/kamar-1')
  expect(await screen.findByRole('heading', { level: 1, name: 'kamar-1, Kos Melati' })).toBeTruthy()
  expect(screen.getByText('Rp750.000')).toBeTruthy()
  expect(screen.getByText('Tamu lapor')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Lihat yang masih kosong' }).getAttribute('href')).toBe('/cari?tipe=kos&tersedia=ya')
})

it('kamar di properti yang sama digabung jadi satu penanda peta', () => {
  const noPoint = unit('c', { property: { ...unit('c').property, slug: 'lain', latitude: null, longitude: null } })
  const groups = groupByProperty([unit('a'), unit('b', { monthly_price: 600000 }), noPoint])
  expect(groups).toHaveLength(1)
  expect(groups[0]).toMatchObject({ lowestPrice: 600000, name: 'Kos Melati' })
  expect(groups[0].units).toHaveLength(2)
})
