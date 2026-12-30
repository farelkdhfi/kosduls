import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import { activeItem, adminNav, publicNav, tenantNav } from './lib/navigation'
import type { Role } from './lib/auth'
import { createQueryClient, meKey } from './lib/queryClient'
import { routes } from './routes'

beforeAll(() => {
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
})
afterEach(cleanup)

const open = (path: string, role?: Role) => {
  const client = createQueryClient()
  if (role) client.setQueryData(meKey, { id: 1, name: 'Tes', email: 'tes@contoh.id', role, must_change_password: false })
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return router
}

it.each<[string, Role | undefined]>([
  ...publicNav.map((item): [string, undefined] => [item.to, undefined]),
  ...adminNav.flatMap((item) => [item, ...(item.tabs ?? [])]).map((page): [string, Role] => [page.to, 'owner']),
  ...tenantNav.map((item): [string, Role] => [item.to, 'tenant']),
])('menu %s mengarah ke halaman yang ada', async (path, role) => {
  open(path, role)
  expect((await screen.findByRole('heading', { level: 1 })).textContent).not.toBe('Halaman tidak ditemukan')
})

it('alamat yang salah menampilkan jalan kembali', () => {
  open('/tidak-ada')
  expect(screen.getByRole('heading', { level: 1, name: 'Halaman tidak ditemukan' })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Kembali ke beranda' }).getAttribute('href')).toBe('/')
})

it.each([
  ['/admin', 'Beranda'],
  ['/admin/pembayaran', 'Tagihan'],
  ['/admin/properti/3/unit/baru', 'Kamar dan rumah'],
  ['/admin/keluhan', 'Kotak masuk'],
  ['/admin/tampilan', 'Pengaturan'],
])('halaman %s menandai menu %s', (path, label) => {
  expect(activeItem(adminNav, path)?.label).toBe(label)
})

it('alamat lama daftar properti pindah ke halaman gabungannya', async () => {
  const router = open('/admin/properti', 'owner')
  await waitFor(() => expect(router.state.location.pathname).toBe('/admin/unit'))
})

it('menu HP terbuka, lalu tertutup setelah memilih halaman', async () => {
  const user = userEvent.setup()
  const router = open('/')
  await user.click(screen.getByRole('button', { name: 'Buka menu' }))
  const menu = document.getElementById('menu-hp')!
  await user.click([...menu.querySelectorAll('a')].find((a) => a.textContent === 'Tanya jawab')!)
  expect(router.state.location.pathname).toBe('/tanya-jawab')
  expect(document.getElementById('menu-hp')).toBeNull()
})
