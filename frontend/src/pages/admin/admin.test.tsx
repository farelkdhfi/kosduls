import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { AdminProperty, AdminUnit } from '../../lib/admin'
import { fitInside } from '../../lib/image'
import { readNumber } from '../../lib/numbers'
import { createQueryClient, meKey } from '../../lib/queryClient'
import { routes } from '../../routes'

// Leaflet butuh browser sungguhan. Pemilih lokasi diganti satu tombol.
vi.mock('../../components/LocationPicker', () => ({
  default: ({ onChange }: { onChange: (p: { latitude: number; longitude: number }) => void }) => (
    <button type="button" onClick={() => onChange({ latitude: -7.3, longitude: 108.2 })}>
      Pilih titik
    </button>
  ),
}))

const room = (id: number, name: string, change: Partial<AdminUnit> = {}): AdminUnit => ({
  id, slug: name, name, category: '', description: '', monthly_price: 750000, size_m2: 9, status: 'tersedia', under_maintenance: false,
  facilities: [{ slug: 'ac', name: 'AC' }], photos: [], ...change,
})
let property: AdminProperty
let handlers: Record<string, (body: unknown) => Response>
const calls: { key: string; body: unknown }[] = []
const ok = (data: unknown, status = 200) => Response.json({ data }, { status })
const fail = (status: number, message: string, fields?: object) => Response.json({ error: { code: 'x', message, fields } }, { status })

beforeEach(() => {
  calls.length = 0
  property = {
    id: 1, slug: 'melati', type: 'kos', name: 'Kos Melati', description: '', occupant_policy: 'putri', address: 'Jl. A', city: 'Tasikmalaya',
    latitude: null, longitude: null, rules: [], is_published: true, photos: [], units: [room(10, 'Kamar 10'), room(2, 'Kamar 2')],
  }
  handlers = {
    'GET /admin/properties/1': () => ok(property),
    'GET /facilities': () => ok([{ slug: 'ac', name: 'AC' }, { slug: 'wifi', name: 'Wi-Fi' }]),
  }
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('fetch', vi.fn(async (path: string, init: RequestInit) => {
    const key = `${init.method} ${path.replace('/api/v1', '')}`
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body
    if (init.method !== 'GET') calls.push({ key, body })
    return handlers[key]?.(body) ?? fail(404, `Tidak ada: ${key}`)
  }))
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const open = (path: string) => {
  const client = createQueryClient()
  client.setQueryData(meKey, { id: 1, name: 'Bu Rina', email: 'rina@contoh.id', role: 'owner', must_change_password: false })
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  return router
}

it('menambah properti mengirim data lengkap lalu membuka halamannya', async () => {
  handlers['POST /admin/properties'] = () => ok({ id: 1 }, 201)
  const router = open('/admin/properti/baru')
  await userEvent.type(await screen.findByLabelText('Nama'), 'Kos Melati')
  await userEvent.type(screen.getByLabelText('Alamat'), 'Jl. A')
  await userEvent.type(screen.getByLabelText('Kota atau kabupaten'), 'Tasikmalaya')
  await userEvent.type(screen.getByLabelText('Peraturan'), 'Tamu lapor{Enter}Tidak merokok')
  await userEvent.click(screen.getByRole('radio', { name: 'Putri' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Pilih titik' }))
  await userEvent.click(screen.getByRole('checkbox', { name: /Tampilkan di website/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Tambah properti' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/admin/properti/1'))
  expect(calls[0].body).toEqual({
    type: 'kos', occupant_policy: 'putri', name: 'Kos Melati', description: '', address: 'Jl. A', city: 'Tasikmalaya',
    rules: ['Tamu lapor', 'Tidak merokok'], is_published: true, latitude: -7.3, longitude: 108.2,
  })
})

it('kesalahan tampil di kolomnya dan isian tidak hilang', async () => {
  handlers['POST /admin/properties/1/units'] = () => fail(422, 'x', { name: 'Nama ini sudah dipakai di properti yang sama.' })
  open('/admin/properti/1/unit/baru')
  const name = await screen.findByLabelText('Nama kamar')
  await userEvent.type(name, 'Kamar 2')
  await userEvent.type(screen.getByLabelText('Harga per bulan (Rp)'), '1250000')
  await userEvent.click(await screen.findByRole('checkbox', { name: 'Wi-Fi' }))
  await userEvent.click(screen.getByRole('button', { name: 'Tambah kamar' }))
  expect(await screen.findByText('Nama ini sudah dipakai di properti yang sama.')).toBeTruthy()
  expect(name.getAttribute('aria-invalid')).toBe('true')
  expect((screen.getByLabelText('Harga per bulan (Rp)') as HTMLInputElement).value).toBe('1.250.000')
  expect(calls[0].body).toMatchObject({ name: 'Kamar 2', monthly_price: 1250000, size_m2: null, facilities: ['wifi'] })
})

it('daftar kamar diurutkan seperti manusia menghitung', async () => {
  open('/admin/properti/1')
  await screen.findByRole('heading', { name: 'Daftar kamar' })
  expect(screen.getAllByRole('link', { name: /^Kamar/ }).map((a) => a.textContent)).toEqual(['Kamar 2', 'Kamar 10'])
})

it('hapus selalu bertanya dulu, dan penolakan dijelaskan', async () => {
  handlers['DELETE /admin/units/2'] = () => fail(409, 'Sudah ada riwayat sewa.')
  open('/admin/properti/1/unit/2')
  await userEvent.click(await screen.findByRole('button', { name: 'Hapus kamar' }))
  expect(calls).toHaveLength(0)
  const dialog = screen.getByRole('dialog')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Hapus kamar' }))
  expect((await within(dialog).findByRole('alert')).textContent).toBe('Sudah ada riwayat sewa.')
})

it('foto yang gagal disebut namanya, yang lain tetap terunggah', async () => {
  handlers['POST /admin/units/2/photos'] = (body) => {
    const size = ((body as FormData).get('photo') as File).size
    return size === 3 ? ok({ id: 5, url: 'https://x/5' }, 201) : fail(422, 'x', { photo: 'Pakai foto berformat JPG, PNG, atau WebP.' })
  }
  open('/admin/properti/1/unit/2')
  const input = (await screen.findByText('Tambah foto')).parentElement!.querySelector('input')!
  await userEvent.upload(input, [new File(['dokumen'], 'rusak.heic', { type: 'image/heic' }), new File(['abc'], 'kamar.jpg', { type: 'image/jpeg' })])
  expect((await screen.findByRole('alert')).textContent).toBe('rusak.heic: Pakai foto berformat JPG, PNG, atau WebP.')
  expect(calls.map((c) => c.key)).toEqual(['POST /admin/units/2/photos', 'POST /admin/units/2/photos'])
})

it('ukuran foto dikecilkan tanpa mengubah perbandingan', () => {
  expect(fitInside(4000, 3000)).toEqual({ width: 2000, height: 1500 })
  expect(fitInside(3000, 4000)).toEqual({ width: 1500, height: 2000 })
  expect(fitInside(800, 600)).toEqual({ width: 800, height: 600 })
})

it('angka bertitik dibaca sebagai bilangan', () => {
  expect(readNumber('1.250.000')).toBe(1250000)
  expect(readNumber('')).toBeNull()
})
