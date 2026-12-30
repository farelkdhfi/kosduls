import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { centered, cropArea } from '../../lib/image'
import { createQueryClient, meKey } from '../../lib/queryClient'
import { routes } from '../../routes'

const calls: { key: string; file?: File }[] = []
let images: Record<string, string | null>
let failure: Response | undefined
let photos: { id: number; url: string }[]
const drawn: number[][] = []

beforeEach(() => {
  calls.length = 0
  drawn.length = 0
  failure = undefined
  images = { utama: null, kos: 'https://x/kos', kontrakan: null }
  photos = [{ id: 7, url: 'https://x/7' }]
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('fetch', vi.fn(async (path: string, init: RequestInit) => {
    const key = `${init.method} ${path.replace('/api/v1', '')}`
    if (key === 'GET /site') return Response.json({ data: { whatsapp: '', images } })
    if (key === 'GET /units?available=true&per_page=3') return Response.json({ data: [], meta: { page: 1, per_page: 3, total: 0 } })
    if (key === 'GET /facilities' || key === 'GET /admin/units') return Response.json({ data: [] })
    if (key === 'GET /admin/properties/1') {
      return Response.json({ data: { id: 1, slug: 'a', type: 'kos', name: 'Kos A', description: '', occupant_policy: 'campur', address: 'Jl. A', city: 'B', latitude: null, longitude: null, rules: [], is_published: true, photos, units: [] } })
    }
    if (init.method === 'GET') return Response.json({ error: { code: 'x', message: `Tidak ada: ${key}` } }, { status: 404 })
    calls.push({ key, file: init.body instanceof FormData ? (init.body.get('photo') as File) : undefined })
    return failure ?? new Response(null, { status: 204 })
  }))
  // jsdom tidak bisa membaca gambar. Semua file dianggap gambar 4000 x 3000.
  vi.stubGlobal('createImageBitmap', vi.fn(async (file: File) => {
    if (file.name.endsWith('.heic')) throw new Error('tidak dikenali')
    return { width: 4000, height: 3000, close: () => {} }
  }))
  HTMLCanvasElement.prototype.getContext = (() => ({ fillRect: () => {}, drawImage: (_: unknown, ...area: number[]) => drawn.push(area) })) as never
  HTMLCanvasElement.prototype.toBlob = function (done) {
    done(new Blob([`${this.width}x${this.height}`], { type: 'image/jpeg' }))
  }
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
  render(<QueryClientProvider client={client}><RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} /></QueryClientProvider>)
}
const jpg = (name = 'kamar.jpg') => new File(['x'], name, { type: 'image/jpeg' })

it('potongan selalu sesuai rasio dan tidak keluar dari gambar', () => {
  expect(cropArea({ width: 4000, height: 3000 }, 4 / 3, centered)).toEqual({ left: 0, top: 0, width: 4000, height: 3000 })
  expect(cropArea({ width: 4000, height: 3000 }, 4 / 5, centered)).toEqual({ left: 800, top: 0, width: 2400, height: 3000 })
  expect(cropArea({ width: 1000, height: 2000 }, 4 / 3, { x: 1, y: 5, zoom: 2 })).toEqual({ left: 500, top: 1625, width: 500, height: 375 })
})

it('mengganti foto tidak menambah foto baru, dan bagiannya bisa digeser', async () => {
  open('/admin/properti/1')
  await userEvent.upload(await screen.findByLabelText('Ganti foto 1'), jpg())
  const dialog = await screen.findByRole('dialog', { name: 'Ganti foto' })
  fireEvent.change(within(dialog).getByLabelText('Perbesar'), { target: { value: '2' } })
  fireEvent.keyDown(within(dialog).getByRole('application'), { key: 'ArrowRight' })
  await waitFor(() => expect(drawn.at(-1)!.slice(0, 4)).toEqual([1100, 750, 2000, 1500]))
  await userEvent.click(within(dialog).getByRole('button', { name: 'Pakai gambar ini' }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ganti foto' })).toBeNull())
  expect(calls.map((c) => c.key)).toEqual(['PUT /admin/photos/7'])
  expect(await calls[0].file!.text()).toBe('1600x1200')
})

it('batal tidak mengirim apa pun', async () => {
  open('/admin/properti/1')
  await userEvent.upload(await screen.findByLabelText('Ganti foto 1'), jpg())
  await userEvent.click(within(await screen.findByRole('dialog', { name: 'Ganti foto' })).getByRole('button', { name: 'Batal' }))
  expect(screen.queryByRole('dialog', { name: 'Ganti foto' })).toBeNull()
  expect(calls).toEqual([])
})

it('banyak foto langsung diunggah dengan rasio yang sama', async () => {
  open('/admin/properti/1')
  await userEvent.upload(await screen.findByLabelText('Tambah foto'), [jpg('a.jpg'), jpg('b.jpg')])
  await waitFor(() => expect(calls.map((c) => c.key)).toEqual(['POST /admin/properties/1/photos', 'POST /admin/properties/1/photos']))
  expect(await calls[1].file!.text()).toBe('1600x1200')
})

it('gambar beranda dipotong sesuai tempatnya, dan yang bawaan tidak punya tombol kembali', async () => {
  open('/admin/tampilan')
  await userEvent.upload(await screen.findByLabelText('Ganti gambar Gambar utama'), jpg())
  const dialog = await screen.findByRole('dialog', { name: 'Gambar utama' })
  await userEvent.click(within(dialog).getByRole('button', { name: 'Pakai gambar ini' }))
  await waitFor(() => expect(calls.map((c) => c.key)).toEqual(['PUT /admin/site-images/utama']))
  expect(await calls[0].file!.text()).toBe('1280x1600')

  // Hanya kartu kamar kos yang memakai gambar sendiri, jadi tombolnya cuma satu.
  await userEvent.click(screen.getByRole('button', { name: 'Pakai bawaan' }))
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Pakai bawaan' }))
  await waitFor(() => expect(calls.at(-1)!.key).toBe('DELETE /admin/site-images/kos'))
})

it('penolakan server dijelaskan, juga untuk format yang tidak dikenal browser', async () => {
  const message = 'Pakai foto berformat JPG, PNG, atau WebP.'
  failure = Response.json({ error: { code: 'invalid_input', message: 'Periksa lagi isiannya.', fields: { photo: message } } }, { status: 422 })
  open('/admin/tampilan')
  await userEvent.upload(await screen.findByLabelText('Ganti gambar Gambar utama'), jpg('foto.heic'))
  expect((await screen.findByRole('alert')).textContent).toBe(message)
})

it('beranda memakai gambar pemilik, dan kembali ke ilustrasi kalau gagal dimuat', async () => {
  images.utama = 'https://x/utama'
  open('/')
  const hero = await screen.findByAltText('Kos dan kontrakan yang disewakan')
  expect(hero.getAttribute('src')).toBe('https://x/utama')
  fireEvent.error(hero)
  expect(await screen.findByRole('img', { name: /Bangunan kos dua lantai/ })).toBeTruthy()
})
