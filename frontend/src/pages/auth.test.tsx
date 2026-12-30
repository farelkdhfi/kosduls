import { onlineManager, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { afterLogin, type User } from '../lib/auth'
import { createQueryClient } from '../lib/queryClient'
import { routes } from '../routes'

const owner: User = { id: 1, name: 'Bu Rina', email: 'rina@contoh.id', role: 'owner', must_change_password: false }
const tenant: User = { id: 2, name: 'Dimas', email: 'dimas@contoh.id', role: 'tenant', must_change_password: false }

let session: User | null
let handlers: Record<string, (body: Record<string, string>) => Response>
const fail = (status: number, code: string, message: string, fields?: object) => Response.json({ error: { code, message, fields } }, { status })

beforeEach(() => {
  session = null
  handlers = {
    'GET /auth/me': () => (session ? Response.json({ data: session }) : fail(401, 'not_logged_in', 'Masuk dulu.')),
    'POST /auth/logout': () => {
      session = null
      return new Response(null, { status: 204 })
    },
  }
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('fetch', vi.fn(async (path: string, init: RequestInit) => {
    const handler = handlers[`${init.method} ${path.replace('/api/v1', '')}`]
    if (!handler) return Response.json({ data: [], meta: { page: 1, per_page: 12, total: 0 } })
    return handler(init.body ? JSON.parse(String(init.body)) : {})
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const open = (path: string) => {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<QueryClientProvider client={createQueryClient()}><RouterProvider router={router} /></QueryClientProvider>)
  return router
}
const at = (router: ReturnType<typeof open>) => router.state.location.pathname + router.state.location.search

it('halaman terkunci mengarah ke login, lalu kembali ke halaman tujuan', async () => {
  handlers['POST /auth/login'] = (body) => {
    if (body.password !== 'kunci rumah 77') return fail(401, 'invalid_credentials', 'Email atau password salah.')
    session = owner
    return Response.json({ data: owner })
  }
  const router = open('/admin/tagihan')
  const email = await screen.findByLabelText('Email')
  expect(at(router)).toBe('/masuk?lanjut=%2Fadmin%2Ftagihan')
  expect(screen.queryByText('Bukti bayar')).toBeNull()

  await userEvent.type(email, 'rina@contoh.id')
  await userEvent.type(screen.getByLabelText('Password'), 'salah{Enter}')
  expect((await screen.findByRole('alert')).textContent).toBe('Email atau password salah.')
  expect((email as HTMLInputElement).value).toBe('rina@contoh.id')

  await userEvent.clear(screen.getByLabelText('Password'))
  await userEvent.type(screen.getByLabelText('Password'), 'kunci rumah 77{Enter}')
  expect(await screen.findByRole('heading', { level: 1, name: 'Tagihan' })).toBeTruthy()
  expect(at(router)).toBe('/admin/tagihan')
})

it('penyewa tidak bisa membuka halaman pemilik', async () => {
  session = tenant
  const router = open('/admin')
  expect(await screen.findByRole('heading', { name: 'Hunian saya' })).toBeTruthy()
  expect(at(router)).toBe('/penyewa')
})

it('password awal wajib diganti sebelum membuka halaman lain', async () => {
  session = { ...tenant, must_change_password: true }
  handlers['PUT /auth/password'] = (body) => {
    if (body.current_password !== 'password awal') return fail(422, 'invalid_input', 'x', { current_password: 'Password yang sekarang salah.' })
    session = tenant
    return Response.json({ data: tenant })
  }
  const router = open('/penyewa/tagihan')
  const current = await screen.findByLabelText('Password sekarang')
  expect(at(router)).toBe('/penyewa/akun')

  await userEvent.type(current, 'salah')
  await userEvent.type(screen.getByLabelText('Password baru'), 'rumah baru 88')
  await userEvent.type(screen.getByLabelText('Ulangi password baru'), 'rumah baru 8{Enter}')
  expect(await screen.findByText('Belum sama dengan password baru.')).toBeTruthy()

  await userEvent.type(screen.getByLabelText('Ulangi password baru'), '8{Enter}')
  expect(await screen.findByText('Password yang sekarang salah.')).toBeTruthy()

  await userEvent.clear(current)
  await userEvent.type(current, 'password awal{Enter}')
  expect((await screen.findByRole('status')).textContent).toBe('Password sudah diganti.')
  await userEvent.click(screen.getByRole('link', { name: 'Tagihan' }))
  expect(at(router)).toBe('/penyewa/tagihan')
})

it('keluar menghapus akses ke halaman terkunci', async () => {
  session = owner
  const router = open('/admin/aktivitas')
  await userEvent.click(await screen.findByRole('button', { name: 'Keluar' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/masuk'))
})

it('server mati tidak dianggap belum login', async () => {
  handlers['GET /auth/me'] = () => fail(403, 'x', 'Server menolak.')
  const router = open('/admin')
  expect(await screen.findByRole('button', { name: 'Coba lagi' })).toBeTruthy()
  expect(at(router)).toBe('/admin')
})

it('tujuan setelah login tidak bisa diarahkan ke website lain', () => {
  expect(afterLogin(owner, '/admin/tagihan?status=telat')).toBe('/admin/tagihan?status=telat')
  for (const bad of [null, '', 'https://jahat.example/admin', '//jahat.example/admin', '/\\jahat.example/admin', '/administrator', '/penyewa', 'javascript:alert(1)', '/admin/../penyewa']) {
    expect(afterLogin(owner, bad)).toBe('/admin')
  }
  expect(afterLogin({ ...tenant, must_change_password: true }, '/penyewa/tagihan')).toBe('/penyewa/akun')
})

it('internet putus langsung diberitahukan, bukan menunggu terus', async () => {
  open('/masuk')
  await userEvent.type(await screen.findByLabelText('Email'), 'rina@contoh.id')
  await userEvent.type(screen.getByLabelText('Password'), 'kunci rumah 77')
  onlineManager.setOnline(false)
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
  try {
    await userEvent.click(screen.getByRole('button', { name: 'Masuk' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Periksa koneksi internet')
  } finally {
    onlineManager.setOnline(true)
  }
})
