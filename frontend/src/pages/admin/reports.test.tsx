import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { addMonths, today } from '../../lib/dates'
import { createQueryClient, meKey } from '../../lib/queryClient'
import { axisTop, describeActivity, type Summary } from '../../lib/reports'
import { routes } from '../../routes'

let handlers: Record<string, (body: unknown) => Response>
const calls: { key: string; body: unknown }[] = []
const ok = (data: unknown, status = 200) => Response.json({ data }, { status })
const month = today().slice(0, 7)
const summary: Summary = {
  units: 9, occupied: 2, maintenance: 1, overdue_count: 1, overdue_amount: 300000, pending_payments: 0, new_inquiries: 2, new_complaints: 0,
  months: [{ month: '2026-12', income: 750000, expenses: 250000 }, { month: '2027-01', income: 0, expenses: 100000 }],
}

beforeEach(() => {
  calls.length = 0
  handlers = { 'GET /admin/properties': () => ok([{ id: 4, name: 'Kos Melati', type: 'kos' }]) }
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('fetch', vi.fn(async (path: string, init: RequestInit) => {
    const key = `${init.method} ${path.replace('/api/v1', '')}`
    const body = init.body ? JSON.parse(String(init.body)) : undefined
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

const open = (path: string) => {
  const client = createQueryClient()
  client.setQueryData(meKey, { id: 1, name: 'Bu Rina', email: 'rina@contoh.id', role: 'owner', must_change_password: false })
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  return router
}

it('ringkasan hanya menampilkan hal yang perlu diurus', async () => {
  handlers['GET /admin/summary'] = () => ok(summary)
  open('/admin')
  expect((await screen.findByRole('link', { name: '1 tagihan telat, total Rp300.000' })).getAttribute('href')).toBe('/admin/tagihan?status=telat')
  expect(screen.getByRole('link', { name: '2 permintaan survei atau booking baru' })).toBeTruthy()
  expect(screen.queryByText(/bukti bayar menunggu/)).toBeNull()
  expect(screen.getByText('6 kosong, 1 sedang diperbaiki')).toBeTruthy()
  const total = screen.getByRole('row', { name: /^Total/ })
  expect([...total.querySelectorAll('td')].map((td) => td.textContent)).toEqual(['Rp750.000', 'Rp350.000', 'Rp400.000'])
})

it('pemilik baru diarahkan menambah properti', async () => {
  handlers['GET /admin/summary'] = () => ok({ ...summary, units: 0, occupied: 0, maintenance: 0 })
  open('/admin')
  expect((await screen.findByRole('link', { name: 'Tambah properti' })).getAttribute('href')).toBe('/admin/properti/baru')
})

it('mencatat pengeluaran untuk satu properti', async () => {
  handlers[`GET /admin/expenses?month=${month}&page=1`] = () => Response.json({ data: [], meta: { page: 1, per_page: 20, total: 0, total_amount: 0 } })
  handlers['POST /admin/expenses'] = () => ok({ id: 1 }, 201)
  open('/admin/pengeluaran')
  await userEvent.click(await screen.findByRole('button', { name: 'Catat pengeluaran' }))
  const dialog = within(screen.getByRole('dialog'))
  await userEvent.type(dialog.getByLabelText('Untuk apa'), 'Listrik')
  await userEvent.type(dialog.getByLabelText('Jumlah (Rp)'), '350000')
  await userEvent.selectOptions(await dialog.findByLabelText('Properti'), await dialog.findByRole('option', { name: 'Kos Melati' }))
  await userEvent.click(dialog.getByRole('button', { name: 'Simpan' }))
  await waitFor(() => expect(calls).toEqual([
    { key: 'POST /admin/expenses', body: { category: 'Listrik', description: '', amount: 350000, spent_on: today(), property_id: 4 } },
  ]))
})

it('unduhan Excel mengikuti saringan laporan', async () => {
  const from = addMonths(`${month}-01`, -5).slice(0, 7)
  handlers[`GET /admin/reports?from=${from}&to=${month}`] = () => ok(summary.months)
  handlers[`GET /admin/reports?from=${from}&to=${month}&property_id=4`] = () => ok(summary.months)
  const router = open('/admin/laporan')
  await screen.findByRole('option', { name: 'Kos Melati' })
  await userEvent.selectOptions(screen.getByLabelText('Properti'), '4')
  expect(router.state.location.search).toBe(`?dari=${from}&sampai=${month}&properti=4`)
  expect(screen.getByRole('link', { name: 'Unduh Excel' }).getAttribute('href')).toBe(`/api/v1/admin/reports/export?from=${from}&to=${month}&property_id=4`)
})

it('aktivitas dibaca sebagai kalimat', () => {
  const entry = { id: 1, actor_name: 'Bu Rina', created_at: '', subject: 'Sari, 01-2027' }
  expect(describeActivity({ ...entry, action: 'accept', entity_type: 'payment' })).toBe('menerima pembayaran tagihan Sari, 01-2027')
  expect(describeActivity({ ...entry, action: 'delete', entity_type: 'photo', subject: '' })).toBe('menghapus satu foto')
  expect(describeActivity({ ...entry, action: 'x', entity_type: 'y', subject: '' })).toBe('mengubah data (y)')
})

it('batas atas grafik selalu bulat dan tidak memotong batang', () => {
  for (const n of [1, 82000, 750000, 1_000_000, 3_450_000, 99_000_000]) {
    expect(axisTop(n)).toBeGreaterThanOrEqual(n)
    expect(axisTop(n)).toBeLessThanOrEqual(n * 2.5 + 4)
  }
  expect(axisTop(750000)).toBe(800000)
  expect(axisTop(0)).toBe(1000000)
})
