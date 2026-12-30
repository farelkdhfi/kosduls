import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { today } from '../../lib/dates'
import { createQueryClient, meKey } from '../../lib/queryClient'
import { readPeriod } from '../../lib/reportPeriod'
import { hideToast } from '../../lib/toast'
import { axisTop, describeActivity, type Figures, type ReportMonth, type Summary } from '../../lib/reports'
import { routes } from '../../routes'

let handlers: Record<string, (body: unknown) => Response>
const calls: { key: string; body: unknown }[] = []
const ok = (data: unknown, status = 200) => Response.json({ data }, { status })
const month = today().slice(0, 7)
const figures = (change: Partial<Figures> = {}): Figures => ({ billed: 0, income: 0, remaining: 0, expenses: 0, ...change })
const months: ReportMonth[] = [
  { month: '2026-12', kos: figures({ billed: 800000, income: 500000, remaining: 300000 }), kontrakan: figures({ billed: 250000, income: 250000 }), umum: figures({ expenses: 250000 }) },
  { month: '2027-01', kos: figures({ expenses: 100000 }), kontrakan: figures(), umum: figures() },
]
const summary: Summary = {
  units: 9, occupied: 2, maintenance: 1, overdue_count: 1, overdue_amount: 300000, pending_payments: 0, new_inquiries: 2, new_complaints: 0,
  months,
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

it('ringkasan hanya menampilkan hal yang perlu diurus', async () => {
  handlers['GET /admin/summary'] = () => ok(summary)
  open('/admin')
  expect((await screen.findByRole('link', { name: '1 tagihan telat, total Rp300.000' })).getAttribute('href')).toBe('/admin/tagihan?status=telat')
  expect(screen.getByRole('link', { name: '2 permintaan survei atau booking baru' })).toBeTruthy()
  expect(screen.queryByText(/bukti transfer perlu/)).toBeNull()
  expect(screen.getByText('6 kosong, 1 sedang diperbaiki')).toBeTruthy()
  const total = screen.getByRole('row', { name: /^Total/ })
  expect([...total.querySelectorAll('td')].map((td) => td.textContent)).toEqual(['Rp750.000', 'Rp350.000', 'Rp400.000'])
})

it('pemilik baru dituntun dari langkah pertama', async () => {
  handlers['GET /admin/summary'] = () => ok({ ...summary, units: 0, occupied: 0, maintenance: 0 })
  handlers['GET /admin/properties'] = () => ok([])
  handlers['GET /admin/settings'] = () => ok({ whatsapp: '', bank_account_number: '' })
  open('/admin')
  expect((await screen.findByRole('link', { name: /Tambahkan kos atau kontrakan/ })).getAttribute('href')).toBe('/admin/properti/baru')
  expect(screen.getByText('0 dari 5 selesai')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Catat pembayaran' })).toBeNull()
})

it('panduan memulai menunjuk yang belum selesai, dan hilang setelah lengkap', async () => {
  handlers['GET /admin/summary'] = () => ok(summary)
  handlers['GET /admin/settings'] = () => ok({ whatsapp: '628123', bank_account_number: '' })
  handlers['GET /admin/properties'] = () => ok([{ id: 4, name: 'Kos Melati', type: 'kos', unit_count: 3, occupied_count: 1, is_published: false }])
  open('/admin')
  expect(await screen.findByText('3 dari 5 selesai')).toBeTruthy()
  expect(screen.getByRole('link', { name: /Tampilkan di website.*Kos Melati belum terlihat/ }).getAttribute('href')).toBe('/admin/properti/4')
  cleanup()
  handlers['GET /admin/settings'] = () => ok({ whatsapp: '628123', bank_account_number: '123456' })
  handlers['GET /admin/properties'] = () => ok([{ id: 4, name: 'Kos Melati', type: 'kos', unit_count: 3, occupied_count: 1, is_published: true }])
  open('/admin')
  await screen.findByText('Perlu diurus')
  expect(screen.queryByText(/dari 5 selesai/)).toBeNull()
})

it('mencatat pengeluaran untuk satu properti', async () => {
  handlers[`GET /admin/expenses?month=${month}&page=1`] = () => Response.json({ data: [], meta: { page: 1, per_page: 20, total: 0, total_amount: 0 } })
  handlers['POST /admin/expenses'] = () => ok({ id: 1 }, 201)
  open('/admin/pengeluaran')
  await userEvent.click(await screen.findByRole('button', { name: 'Catat pengeluaran' }))
  const dialog = within(screen.getByRole('dialog'))
  await userEvent.click(dialog.getByRole('radio', { name: 'Listrik' }))
  await userEvent.type(dialog.getByLabelText('Jumlah (Rp)'), '350000')
  await userEvent.selectOptions(await dialog.findByLabelText('Properti'), await dialog.findByRole('option', { name: 'Kos Melati' }))
  await userEvent.click(dialog.getByRole('button', { name: 'Simpan' }))
  await waitFor(() => expect(calls).toEqual([
    { key: 'POST /admin/expenses', body: { category: 'Listrik', description: '', amount: 350000, spent_on: today(), property_id: 4 } },
  ]))
  expect(await screen.findByText('Pengeluaran Listrik Rp350.000 sudah tersimpan')).toBeTruthy()
})

it('pengeluaran lain-lain bisa diberi nama sendiri', async () => {
  handlers[`GET /admin/expenses?month=${month}&page=1`] = () => Response.json({ data: [], meta: { page: 1, per_page: 20, total: 0, total_amount: 0 } })
  handlers['POST /admin/expenses'] = () => ok({ id: 1 }, 201)
  open('/admin/pengeluaran')
  await userEvent.click(await screen.findByRole('button', { name: 'Catat pengeluaran' }))
  const dialog = within(screen.getByRole('dialog'))
  await userEvent.click(dialog.getByRole('radio', { name: 'Lainnya' }))
  await userEvent.type(dialog.getByLabelText('Tulis sendiri'), 'Iuran RT')
  await userEvent.type(dialog.getByLabelText('Jumlah (Rp)'), '50000')
  await userEvent.click(dialog.getByRole('button', { name: 'Simpan' }))
  await waitFor(() => expect(calls[0]?.body).toMatchObject({ category: 'Iuran RT', amount: 50000, property_id: null }))
})

const cells = (row: HTMLElement) => [...row.querySelectorAll('td')].map((td) => td.textContent)
const report = { months, units: [{ id: 1, name: 'K01', category: 'Dengan kamar', property_name: 'Kontrakan Anggrek', property_type: 'kontrakan', billed: 250000, income: 250000, remaining: 0 }] }

it('laporan tahunan memisahkan kontrakan dan kos, lalu bisa digabung', async () => {
  const year = today().slice(0, 4)
  handlers[`GET /admin/reports?from=${year}-01-01&to=${year}-12-31`] = () => ok(report)
  const router = open('/admin/laporan')
  const monthly = await screen.findByRole('region', { name: 'Laporan per bulan' })
  expect(cells(within(monthly).getByRole('row', { name: /^Total/ }))).toEqual(['Rp250.000', 'Rp500.000', 'Rp750.000', 'Rp300.000', 'Rp350.000', 'Rp400.000'])
  const recap = within(screen.getByRole('region', { name: 'Rekap kontrakan dan kos' }))
  expect(cells(recap.getByRole('row', { name: /^Laba bersih/ }))).toEqual(['Rp250.000', 'Rp400.000', '-Rp250.000', 'Rp400.000'])
  expect(cells(within(screen.getByRole('region', { name: 'Laporan per unit' })).getByRole('row', { name: /K01/ }))).toEqual(['Rp250.000', 'Rp250.000', 'Rp0'])
  expect(screen.getByRole('link', { name: 'Unduh Excel' }).getAttribute('href')).toBe(`/api/v1/admin/reports/export?from=${year}-01-01&to=${year}-12-31&split=1`)

  await userEvent.click(screen.getByRole('radio', { name: 'Digabung' }))
  expect(router.state.location.search).toBe('?tampilan=gabung')
  expect(cells(within(monthly).getByRole('row', { name: /^Total/ }))).toEqual(['Rp1.050.000', 'Rp750.000', 'Rp300.000', 'Rp350.000', 'Rp400.000'])
  expect(screen.queryByRole('region', { name: 'Rekap kontrakan dan kos' })).toBeNull()
})

it('laporan satu bulan untuk kos saja', async () => {
  const query = '?from=2027-02-01&to=2027-02-28&type=kos'
  handlers[`GET /admin/reports${query}`] = () => ok({ months: [months[1]], units: [] })
  open('/admin/laporan?periode=bulan&bulan=2027-02&jenis=kos')
  await screen.findByRole('region', { name: 'Laporan per bulan' })
  expect(screen.queryByRole('radio', { name: 'Digabung' })).toBeNull()
  expect(screen.getByRole('link', { name: 'Unduh Excel' }).getAttribute('href')).toBe(`/api/v1/admin/reports/export${query}`)
})

it('periode bebas menolak tanggal yang terbalik', async () => {
  open('/admin/laporan?periode=bebas&dari=2027-03-10&sampai=2027-01-05')
  expect(await screen.findByText('Tidak boleh sebelum tanggal awal.')).toBeTruthy()
  expect(screen.queryByRole('link', { name: 'Unduh Excel' })).toBeNull()
})

it('periode laporan dibaca dari alamat halaman', () => {
  const read = (query: string) => {
    const { from, to } = readPeriod(new URLSearchParams(query), '2027-01-15')
    return `${from} ${to}`
  }
  expect(read('')).toBe('2027-01-01 2027-12-31')
  expect(read('periode=bulan&bulan=2028-02')).toBe('2028-02-01 2028-02-29')
  expect(read('periode=bulan&bulan=2028-13')).toBe('2027-01-01 2027-01-31')
  expect(read('periode=tahun&tahun=2025')).toBe('2025-01-01 2025-12-31')
  expect(read('periode=bebas')).toBe('2026-11-01 2027-01-15')
  expect(read('periode=bebas&dari=2026-12-10&sampai=2027-01-09')).toBe('2026-12-10 2027-01-09')
})

it('kamar dan rumah bisa disaring dan menonjolkan tunggakan', async () => {
  const base = { is_published: true, property_id: 4, property_name: 'Kontrakan Anggrek', property_type: 'kontrakan', monthly_price: 600000 }
  const occupant = { lease_id: 1, tenant_id: 9, name: 'Sari', phone: '', monthly_rent: 600000, due_day: 31, start_date: '2026-12-31', next_due: '2027-02-28', arrears: 450000 }
  handlers['GET /admin/units'] = () =>
    ok([
      { ...base, id: 1, name: 'K10', category: 'Dengan kamar', status: 'terisi', occupant },
      { ...base, id: 2, name: 'K2', category: 'Tanpa kamar', status: 'tersedia', occupant: null },
      { ...base, id: 3, name: 'C1', category: '', status: 'gratis', property_id: 5, property_name: 'Kos Melati', property_type: 'kos', occupant: { ...occupant, tenant_id: 10, name: 'Dimas', monthly_rent: 0, next_due: null, arrears: 0 } },
    ])
  handlers['GET /admin/properties'] = () =>
    ok([
      { id: 4, name: 'Kontrakan Anggrek', type: 'kontrakan', city: '', unit_count: 2, occupied_count: 1, is_published: true, cover_url: null },
      { id: 5, name: 'Kos Melati', type: 'kos', city: '', unit_count: 1, occupied_count: 1, is_published: true, cover_url: null },
      { id: 6, name: 'Kos Baru', type: 'kos', city: '', unit_count: 0, occupied_count: 0, is_published: false, cover_url: null },
    ])
  open('/admin/unit')
  expect(await screen.findByRole('radio', { name: 'Kosong (1)' })).toBeTruthy()
  // K2 sebelum K10.
  expect(screen.getAllByRole('rowheader').map((h) => h.querySelector('a')?.textContent)).toEqual(['K2', 'K10', 'C1'])
  // Yang belum punya isi tetap terlihat, supaya jelas langkah berikutnya.
  expect(screen.getByRole('heading', { name: 'Kos Baru' })).toBeTruthy()
  expect(screen.getAllByText(/Rp450.000/)).toHaveLength(2)
  expect(screen.getByRole('link', { name: 'Isi penyewa' })).toBeTruthy()
  await userEvent.click(screen.getByRole('radio', { name: 'Kos' }))
  expect(screen.getAllByRole('rowheader')).toHaveLength(1)
  await userEvent.click(screen.getByRole('radio', { name: 'Kos dan kontrakan' }))
  await userEvent.type(screen.getByRole('searchbox'), 'tanpa{Enter}')
  expect(screen.queryByRole('heading', { name: 'Kos Baru' })).toBeNull()
  expect(screen.getAllByRole('rowheader').map((h) => h.querySelector('a')?.textContent)).toEqual(['K2'])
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
