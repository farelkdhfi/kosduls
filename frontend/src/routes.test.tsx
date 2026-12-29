import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import { adminNav, publicNav, tenantNav } from './lib/navigation'
import { createQueryClient } from './lib/queryClient'
import { routes } from './routes'

beforeAll(() => {
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
})
afterEach(cleanup)

const open = (path: string) => {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return router
}

it.each([...publicNav, ...adminNav, ...tenantNav].map((item) => item.to))('menu %s mengarah ke halaman yang ada', (path) => {
  open(path)
  expect(screen.getByRole('heading', { level: 1 }).textContent).not.toBe('Halaman tidak ditemukan')
})

it('alamat yang salah menampilkan jalan kembali', () => {
  open('/tidak-ada')
  expect(screen.getByRole('heading', { level: 1, name: 'Halaman tidak ditemukan' })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Kembali ke beranda' }).getAttribute('href')).toBe('/')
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
