import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { AdminProperty, AdminUnit } from '../../lib/admin'
import { fitInside } from '../../lib/image'
import { readNumber } from '../../lib/numbers'
import { createQueryClient, meKey } from '../../lib/queryClient'
import { hideToast } from '../../lib/toast'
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
  hideToast()
  vi.unstubAllGlobals()
})

const open = (path: string) => {
  const client = createQueryClient()
  client.setQueryData(meKey, { id: 1, name: 'Bu Rina', email: 'rina@contoh.id', role: 'owner', must_change_password: false })
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  return router
}

it('menambah properti mengirim data lengkap lalu lanjut ke kamar pertamanya', async () => {
  handlers['POST /admin/properties'] = () => ok({ id: 1 }, 201)
  const router = open('/admin/properti/baru')
  await userEvent.type(await screen.findByLabelText('Nama'), 'Kos Melati')
  await userEvent.type(screen.getByLabelText('Alamat'), 'Jl. A')
  await userEvent.type(screen.getByLabelText('Kota atau kabupaten'), 'Tasikmalaya')
  await userEvent.type(screen.getByLabelText('Peraturan'), 'Tamu lapor{Enter}Tidak merokok')
  await userEvent.click(screen.getByRole('radio', { name: 'Putri' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Pilih titik' }))
  await userEvent.click(screen.getByRole('checkbox', { name: /Tampilkan di website/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Simpan dan lanjut' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/admin/properti/1/unit/baru'))
  expect(await screen.findByText('Kos Melati sudah ditambahkan')).toBeTruthy()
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
  await userEvent.click(screen.getByRole('button', { name: 'Simpan' }))
  expect(await screen.findByText('Nama ini sudah dipakai di properti yang sama.')).toBeTruthy()
  expect(name.getAttribute('aria-invalid')).toBe('true')
  expect(document.activeElement).toBe(name)
  expect((screen.getByLabelText('Harga per bulan (Rp)') as HTMLInputElement).value).toBe('1.250.000')
  expect(calls[0].body).toMatchObject({ name: 'Kamar 2', monthly_price: 1250000, size_m2: null, facilities: ['wifi'] })
  // Pesannya hilang begitu isiannya diperbaiki.
  await userEvent.type(name, '2')
  expect(screen.queryByText('Nama ini sudah dipakai di properti yang sama.')).toBeNull()
})

it('kamar berikutnya meneruskan harga dan fasilitas yang sama', async () => {
  handlers['POST /admin/properties/1/units'] = () => ok({ id: 3 }, 201)
  open('/admin/properti/1/unit/baru')
  await userEvent.type(await screen.findByLabelText('Nama kamar'), 'Kamar 3')
  await userEvent.type(screen.getByLabelText('Harga per bulan (Rp)'), '500000')
  await userEvent.click(screen.getByRole('checkbox', { name: 'AC' }))
  await userEvent.click(screen.getByRole('button', { name: 'Simpan, tambah lagi' }))
  await waitFor(() => expect((screen.getByLabelText('Nama kamar') as HTMLInputElement).value).toBe(''))
  expect((screen.getByLabelText('Harga per bulan (Rp)') as HTMLInputElement).value).toBe('500.000')
  expect((screen.getByRole('checkbox', { name: 'AC' }) as HTMLInputElement).checked).toBe(true)
  await userEvent.type(screen.getByLabelText('Nama kamar'), 'Kamar 4')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan, tambah lagi' }))
  await waitFor(() => expect(calls).toHaveLength(2))
  expect(calls[1].body).toMatchObject({ name: 'Kamar 4', monthly_price: 500000, facilities: ['ac'] })
})

it('meninggalkan isian yang belum disimpan bertanya dulu', async () => {
  const router = open('/admin/properti/1/unit/2')
  const price = await screen.findByLabelText('Harga per bulan (Rp)')
  expect((screen.getByRole('button', { name: 'Simpan' }) as HTMLButtonElement).disabled).toBe(true)
  await userEvent.clear(price)
  await userEvent.type(price, '800000')
  expect(screen.getByText('Belum disimpan')).toBeTruthy()
  void router.navigate('/admin/laporan')
  const dialog = await screen.findByRole('dialog', { name: 'Perubahan belum disimpan' })
  expect(router.state.location.pathname).toBe('/admin/properti/1/unit/2')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Tinggalkan' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/admin/laporan'))
})

it('setelah tersimpan, halaman bisa langsung ditinggalkan', async () => {
  handlers['PUT /admin/units/2'] = () => ok({ id: 2 })
  const router = open('/admin/properti/1/unit/2')
  await userEvent.type(await screen.findByLabelText('Keterangan (boleh kosong)'), 'Dekat tangga')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan' }))
  expect(await screen.findByText('Perubahan Kamar 2 sudah tersimpan')).toBeTruthy()
  expect(screen.getByText('Sudah tersimpan')).toBeTruthy()
  void router.navigate('/admin/laporan')
  await waitFor(() => expect(router.state.location.pathname).toBe('/admin/laporan'))
})

it('properti ditampilkan di website dengan satu tombol, tanpa mengubah data lain', async () => {
  property.is_published = false
  property.rules = ['Tamu lapor']
  handlers['PUT /admin/properties/1'] = () => ok({ id: 1 })
  open('/admin/properti/1')
  await userEvent.click(await screen.findByRole('button', { name: 'Tampilkan sekarang' }))
  await waitFor(() => expect(calls).toHaveLength(1))
  expect(calls[0].body).toEqual({
    type: 'kos', name: 'Kos Melati', description: '', occupant_policy: 'putri', address: 'Jl. A', city: 'Tasikmalaya', latitude: null, longitude: null, rules: ['Tamu lapor'], is_published: true,
  })
})

it('daftar kamar diurutkan seperti manusia menghitung', async () => {
  open('/admin/properti/1')
  await screen.findByRole('heading', { name: 'Daftar kamar' })
  expect(screen.getAllByRole('link', { name: /^Kamar \d/ }).map((a) => a.textContent)).toEqual(['Kamar 2', 'Kamar 10'])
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
