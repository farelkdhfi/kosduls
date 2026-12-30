import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { AdminComplaint, MyLease } from '../lib/complaints'
import { createQueryClient, meKey } from '../lib/queryClient'
import { routes } from '../routes'

const lease: MyLease = {
  id: 3, start_date: '2026-12-12', monthly_rent: 750000, deposit: 0, due_day: 12, unit_name: 'Kamar 1', property_name: 'Kos Melati', address: 'Jl. A',
  city: 'Tasikmalaya', latitude: null, longitude: null, rules: ['Tamu lapor'],
}
const complaint: AdminComplaint = {
  id: 7, title: 'Keran bocor', description: 'Sejak pagi', status: 'baru', owner_note: '', has_photo: true, created_at: '2027-01-04T03:00:00Z',
  updated_at: '2027-01-04T03:00:00Z', unit_name: 'Kamar 1', property_name: 'Kos Melati', tenant_id: 9, tenant_name: 'Sari', tenant_phone: '6281234567890',
}
const invoice = (id: number, period: string, status: string) => ({ id, period, status, description: '', amount: 750000, paid: 0, remaining: 750000, due_date: `${period}-12`, unit_name: 'Kamar 1', property_name: 'Kos Melati', payments: [] })
let handlers: Record<string, (body: unknown) => Response>
const calls: { key: string; body: unknown }[] = []
const ok = (data: unknown, status = 200) => Response.json({ data }, { status })

beforeEach(() => {
  calls.length = 0
  handlers = {
    'GET /tenant/leases': () => ok([lease]),
    'GET /tenant/complaints': () => ok([]),
    'GET /tenant/invoices': () => ok([]),
    'GET /tenant/payment-info': () => ok({ bank_name: '', bank_account_number: '', bank_account_name: '', whatsapp: '6281200000000' }),
  }
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('fetch', vi.fn(async (path: string, init: RequestInit) => {
    const key = `${init.method} ${path.replace('/api/v1', '')}`
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body
    if (init.method !== 'GET') calls.push({ key, body })
    return handlers[key]?.(body) ?? Response.json({ error: { code: 'x', message: `Tidak ada: ${key}` } }, { status: 404 })
  }))
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const open = (path: string, role: 'owner' | 'tenant') => {
  const client = createQueryClient()
  client.setQueryData(meKey, { id: 9, name: 'Sari', email: 'sari@contoh.id', role, must_change_password: false })
  render(<QueryClientProvider client={client}><RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} /></QueryClientProvider>)
}

it('halaman utama menonjolkan tagihan yang paling lama belum dibayar', async () => {
  handlers['GET /tenant/invoices'] = () => ok([invoice(3, '2027-02', 'belum_bayar'), invoice(2, '2027-01', 'telat'), invoice(1, '2026-12', 'lunas')])
  open('/penyewa', 'tenant')
  expect(await screen.findByText('Sewa Januari 2027, dan 1 lainnya')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Bayar sekarang' }).getAttribute('href')).toBe('/penyewa/tagihan')
  expect(screen.getByText('Tamu lapor')).toBeTruthy()
  expect(screen.queryByText('Deposit')).toBeNull()
})

it('penyewa yang sudah pindah tetap bisa membuka akunnya', async () => {
  handlers['GET /tenant/leases'] = () => ok([])
  open('/penyewa', 'tenant')
  expect(await screen.findByText('Tidak ada sewa yang berjalan')).toBeTruthy()
  expect(screen.queryByRole('link', { name: 'Laporkan kerusakan' })).toBeNull()
})

it('keluhan bisa dikirim tanpa foto', async () => {
  handlers['POST /tenant/complaints'] = () => ok({ id: 1 }, 201)
  open('/penyewa/keluhan', 'tenant')
  await userEvent.click(await screen.findByRole('button', { name: 'Kirim keluhan' }))
  const dialog = within(screen.getByRole('dialog'))
  expect(dialog.queryByLabelText('Hunian')).toBeNull()
  await userEvent.type(dialog.getByLabelText('Judul'), 'Lampu mati')
  await userEvent.type(dialog.getByLabelText('Ceritakan masalahnya'), 'Sejak semalam')
  await userEvent.click(dialog.getByRole('button', { name: 'Kirim keluhan' }))
  await waitFor(() => expect(calls).toHaveLength(1))
  expect(Object.fromEntries(calls[0].body as FormData)).toEqual({ lease_id: '3', title: 'Lampu mati', description: 'Sejak semalam' })
})

it('penyewa dengan dua hunian memilih yang mana, dan fotonya ikut terkirim', async () => {
  handlers['GET /tenant/leases'] = () => ok([lease, { ...lease, id: 4, unit_name: 'Kamar 2' }])
  handlers['POST /tenant/complaints'] = () => ok({ id: 1 }, 201)
  open('/penyewa/keluhan', 'tenant')
  await userEvent.click(await screen.findByRole('button', { name: 'Kirim keluhan' }))
  const dialog = within(screen.getByRole('dialog'))
  await userEvent.selectOptions(dialog.getByLabelText('Hunian'), '4')
  await userEvent.type(dialog.getByLabelText('Judul'), 'Keran')
  await userEvent.type(dialog.getByLabelText('Ceritakan masalahnya'), 'Bocor')
  await userEvent.upload(dialog.getByLabelText('Foto (boleh kosong)'), new File(['x'], 'a.jpg', { type: 'image/jpeg' }))
  await userEvent.click(dialog.getByRole('button', { name: 'Kirim keluhan' }))
  await waitFor(() => expect(calls).toHaveLength(1))
  const sent = calls[0].body as FormData
  expect(sent.get('lease_id')).toBe('4')
  expect(sent.get('photo')).toBeInstanceOf(Blob)
})

it('balasan pemilik ikut terkirim saat status diubah', async () => {
  handlers['GET /admin/complaints?status=baru&page=1'] = () => Response.json({ data: [complaint], meta: { page: 1, per_page: 20, total: 1 } })
  handlers['PATCH /admin/complaints/7'] = () => new Response(null, { status: 204 })
  open('/admin/keluhan', 'owner')
  await userEvent.type(await screen.findByLabelText('Balasan untuk penyewa'), 'Tukang datang besok')
  await userEvent.click(screen.getByRole('button', { name: 'Mulai dikerjakan' }))
  expect(calls).toEqual([{ key: 'PATCH /admin/complaints/7', body: { status: 'dikerjakan', owner_note: 'Tukang datang besok' } }])
  expect(await screen.findByText('"Keran bocor" ditandai sedang dikerjakan')).toBeTruthy()
  expect(screen.getByRole('img', { name: /Foto keluhan Keran bocor/ }).getAttribute('src')).toBe('/api/v1/complaints/7/photo')
})
