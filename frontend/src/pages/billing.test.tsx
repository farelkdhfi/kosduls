import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { reminderMessage, type Invoice, type Payment, type TenantInvoice } from '../lib/billing'
import { formatPeriod, recentPeriods, today } from '../lib/dates'
import { createQueryClient, meKey } from '../lib/queryClient'
import { routes } from '../routes'

const bank = { bank_name: 'BCA', bank_account_number: '1234567890', bank_account_name: 'Rina' }
const invoice: Invoice = {
  id: 1, period: '2027-01', amount: 750000, due_date: '2027-01-05', status: 'telat', payment_id: null, tenant_id: 9, tenant_name: 'Sari',
  tenant_phone: '6281234567890', unit_name: 'Kamar 1', property_name: 'Kos Melati',
}
const payment: Payment = {
  id: 5, method: 'transfer', status: 'menunggu', paid_on: '2027-01-04', created_at: '2027-01-04T03:00:00Z', reject_reason: null, receipt_number: null,
  has_proof: true, period: '2027-01', amount: 750000, tenant_name: 'Sari', tenant_phone: '6281234567890', unit_name: 'Kamar 1', property_name: 'Kos Melati',
}
let handlers: Record<string, (body: unknown) => Response>
const calls: { key: string; body: unknown }[] = []
const ok = (data: unknown, status = 200) => Response.json({ data }, { status })
const page = (data: unknown[]) => Response.json({ data, meta: { page: 1, per_page: 20, total: data.length } })
const done = () => new Response(null, { status: 204 })

beforeEach(() => {
  calls.length = 0
  handlers = { 'GET /admin/settings': () => ok(bank), 'GET /tenant/payment-info': () => ok({ ...bank, whatsapp: '' }) }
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
  client.setQueryData(meKey, { id: 1, name: 'Tes', email: 'tes@contoh.id', role, must_change_password: false })
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  return router
}

it('pemilik mencatat bayar tunai, lalu kwitansinya bisa diunduh', async () => {
  let current = invoice
  handlers['GET /admin/invoices?page=1'] = () => page([current])
  handlers['POST /admin/invoices/1/cash-payments'] = () => {
    current = { ...invoice, status: 'lunas', payment_id: 8 }
    return ok({ id: 8 }, 201)
  }
  open('/admin/tagihan', 'owner')
  await userEvent.click(await screen.findByRole('button', { name: 'Catat bayar tunai' }))
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Catat lunas' }))
  expect((await screen.findByRole('link', { name: 'Unduh kwitansi' })).getAttribute('href')).toBe('/api/v1/payments/8/receipt')
  expect(calls[0].body).toEqual({ paid_on: today() })
  expect(screen.queryByRole('button', { name: 'Batalkan' })).toBeNull()
})

it('saringan tagihan masuk ke alamat halaman', async () => {
  const bulan = today().slice(0, 7)
  handlers['GET /admin/invoices?page=1'] = () => page([invoice])
  handlers['GET /admin/invoices?status=telat&page=1'] = () => page([invoice])
  handlers[`GET /admin/invoices?status=telat&period=${bulan}&page=1`] = () => page([])
  const router = open('/admin/tagihan', 'owner')
  await userEvent.click(await screen.findByRole('radio', { name: 'Telat' }))
  await userEvent.selectOptions(screen.getByLabelText('Bulan'), bulan)
  expect(router.state.location.search).toBe(`?status=telat&bulan=${bulan}`)
  expect(await screen.findByText('Tidak ada tagihan yang cocok dengan pilihan ini.')).toBeTruthy()
})

it('menolak bukti butuh alasan yang dilihat penyewa', async () => {
  handlers['GET /admin/payments?status=menunggu&page=1'] = () => page([payment])
  handlers['POST /admin/payments/5/reject'] = done
  open('/admin/pembayaran', 'owner')
  await userEvent.click(await screen.findByRole('button', { name: 'Tolak' }))
  const dialog = within(screen.getByRole('dialog'))
  await userEvent.type(dialog.getByLabelText('Alasan'), 'Jumlahnya kurang')
  await userEvent.click(dialog.getByRole('button', { name: 'Tolak' }))
  await waitFor(() => expect(calls).toEqual([{ key: 'POST /admin/payments/5/reject', body: { reason: 'Jumlahnya kurang' } }]))
})

it('menerima bukti yang ternyata sudah diperiksa menampilkan penjelasan', async () => {
  handlers['GET /admin/payments?status=menunggu&page=1'] = () => page([payment])
  handlers['POST /admin/payments/5/accept'] = () => Response.json({ error: { code: 'already_reviewed', message: 'Sudah diperiksa.' } }, { status: 409 })
  open('/admin/pembayaran', 'owner')
  await userEvent.click(await screen.findByRole('button', { name: 'Uang sudah masuk' }))
  expect((await screen.findByRole('alert')).textContent).toBe('Sudah diperiksa.')
})

it('penyewa melihat alasan penolakan lalu mengirim bukti lagi', async () => {
  const mine: TenantInvoice = {
    ...invoice, payments: [{ id: 5, method: 'transfer', status: 'ditolak', paid_on: '2027-01-04', reject_reason: 'Foto buram', has_proof: true, created_at: payment.created_at }],
  }
  let current = mine
  handlers['GET /tenant/invoices'] = () => ok([current])
  handlers['POST /tenant/invoices/1/payments'] = () => {
    current = { ...mine, status: 'menunggu', payments: [{ ...mine.payments[0], id: 6, status: 'menunggu', reject_reason: null }, ...mine.payments] }
    return ok({ id: 6 }, 201)
  }
  open('/penyewa/tagihan', 'tenant')
  expect(await screen.findByText(/Foto buram/)).toBeTruthy()
  expect(await screen.findByText('1234567890')).toBeTruthy()

  await userEvent.click(screen.getByRole('button', { name: 'Kirim bukti bayar' }))
  const dialog = within(screen.getByRole('dialog'))
  await userEvent.click(dialog.getByRole('button', { name: 'Kirim bukti' }))
  expect(await dialog.findByText('Pilih satu foto.')).toBeTruthy()
  expect(calls).toHaveLength(0)

  await userEvent.upload(dialog.getByLabelText('Foto atau tangkapan layar'), new File(['x'], 'bukti.jpg', { type: 'image/jpeg' }))
  await userEvent.click(dialog.getByRole('button', { name: 'Kirim bukti' }))
  expect((await screen.findByRole('link', { name: 'Lihat bukti' })).getAttribute('href')).toBe('/api/v1/payments/6/proof')
  expect((calls[0].body as FormData).get('paid_on')).toBe(today())
  expect(screen.queryByText(/Foto buram/)).toBeNull()
})

it('pesan pengingat menyebut jumlah, tanggal, dan rekening', () => {
  const late = reminderMessage(invoice, bank, 'https://kosduls.com')
  expect(late).toContain('bulan Januari 2027 sebesar Rp750.000 sudah lewat jatuh tempo tanggal 5 Januari 2027')
  expect(late).toContain('BCA 1234567890 atas nama Rina')
  expect(reminderMessage({ ...invoice, status: 'belum_bayar' }, undefined, 'https://kosduls.com')).toContain('jatuh tempo tanggal 5 Januari 2027.\n\nSetelah membayar, unggah buktinya di https://kosduls.com/penyewa/tagihan')
})

it('daftar bulan melewati pergantian tahun', () => {
  const periods = recentPeriods('2026-12-31')
  expect([periods[0], periods[1], periods[12]]).toEqual(['2027-01', '2026-12', '2026-01'])
  expect(formatPeriod(periods[0])).toBe('Januari 2027')
})
