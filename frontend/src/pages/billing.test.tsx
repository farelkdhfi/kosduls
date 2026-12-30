import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { reminderMessage, type Invoice, type InvoicePayment, type Payment } from '../lib/billing'
import { addMonths, dueText, formatPeriod, recentPeriods, today } from '../lib/dates'
import { hideToast } from '../lib/toast'
import { createQueryClient, meKey } from '../lib/queryClient'
import { routes } from '../routes'

const bank = { bank_name: 'BCA', bank_account_number: '1234567890', bank_account_name: 'Rina' }
const invoice: Invoice = {
  id: 1, period: '2027-01', description: '', amount: 750000, paid: 0, remaining: 750000, due_date: '2027-01-05', status: 'telat', tenant_id: 9, tenant_name: 'Sari',
  tenant_phone: '6281234567890', tenant_has_account: true, unit_name: 'Kamar 1', property_name: 'Kos Melati', payments: [],
}
const paid: InvoicePayment = {
  id: 5, method: 'transfer', status: 'menunggu', amount: 750000, note: '', paid_on: '2027-01-04', created_at: '2027-01-04T03:00:00Z', reject_reason: null, has_proof: true,
}
const payment: Payment = {
  ...paid, receipt_number: null, invoice_id: 1, period: '2027-01', description: '', invoice_amount: 750000, remaining: 750000,
  tenant_name: 'Sari', tenant_phone: '6281234567890', unit_name: 'Kamar 1', property_name: 'Kos Melati',
}
/** Tagihan yang belum lunas menurut server. */
let unpaid: Invoice[]
let handlers: Record<string, (body: unknown) => Response>
const calls: { key: string; body: unknown }[] = []
const ok = (data: unknown, status = 200) => Response.json({ data }, { status })
const page = (data: unknown[]) => Response.json({ data, meta: { page: 1, per_page: 20, total: data.length } })
const done = () => new Response(null, { status: 204 })

beforeEach(() => {
  unpaid = [invoice]
  calls.length = 0
  handlers = {
    ...Object.fromEntries(['menunggu', 'telat', 'sebagian', 'belum_bayar'].map((status) => [`GET /admin/invoices?status=${status}&page=1`, () => page(unpaid.filter((v) => v.status === status))])),
    'GET /admin/settings': () => ok(bank), 'GET /tenant/payment-info': () => ok({ ...bank, whatsapp: '' }),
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
  hideToast()
  vi.unstubAllGlobals()
})

const open = (path: string, role: 'owner' | 'tenant') => {
  const client = createQueryClient()
  client.setQueryData(meKey, { id: 1, name: 'Tes', email: 'tes@contoh.id', role, must_change_password: false })
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  return router
}

it('pemilik mencatat pembayaran sebagian, lalu sisanya terlihat', async () => {
  handlers['POST /admin/invoices/1/payments'] = () => {
    unpaid = [{ ...invoice, paid: 300000, remaining: 450000, payments: [{ ...paid, id: 8, method: 'tunai', status: 'diterima', amount: 300000, note: 'Titip ke penjaga', has_proof: false }] }]
    return ok({ id: 8 }, 201)
  }
  open('/admin/tagihan', 'owner')
  await userEvent.click(await screen.findByRole('button', { name: 'Catat pembayaran' }))
  const dialog = within(screen.getByRole('dialog'))
  const amount = dialog.getByLabelText('Jumlah diterima (Rp)') as HTMLInputElement
  expect(amount.value).toBe('750.000')
  expect(dialog.getByText('Tagihannya langsung lunas.')).toBeTruthy()
  await userEvent.click(dialog.getByRole('radio', { name: 'Tunai' }))
  await userEvent.clear(amount)
  await userEvent.type(amount, '300000')
  expect(dialog.getByText('Setelah ini masih tersisa Rp450.000.')).toBeTruthy()
  await userEvent.type(dialog.getByLabelText('Catatan (boleh kosong)'), 'Titip ke penjaga')
  await userEvent.click(dialog.getByRole('button', { name: 'Simpan pembayaran' }))
  expect(await screen.findByText('Pembayaran Rp300.000 dicatat')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Kwitansi' }).getAttribute('href')).toBe('/api/v1/payments/8/receipt')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(calls[0].body).toEqual({ method: 'tunai', amount: 300000, paid_on: today(), note: 'Titip ke penjaga' })

  const row = within(screen.getByRole('article'))
  expect(await row.findByText('Rp450.000')).toBeTruthy()
  await userEvent.click(row.getByRole('button', { name: 'Rincian' }))
  expect(row.getByRole('link', { name: 'Unduh kwitansi' }).getAttribute('href')).toBe('/api/v1/payments/8/receipt')
  expect(row.getByText(/Tunai, 4 Januari 2027. Titip ke penjaga/)).toBeTruthy()
  // Tagihan yang sudah dibayar sebagian tidak bisa dibatalkan, tapi pembayarannya bisa.
  expect(row.queryByRole('button', { name: 'Batalkan tagihan' })).toBeNull()
  expect(row.getByRole('button', { name: 'Batalkan pembayaran' })).toBeTruthy()
})

it('tagihan yang belum lunas dikelompokkan dari yang paling mendesak, tanpa yang dobel', async () => {
  const late = { ...invoice, id: 2, tenant_name: 'Budi', due_date: '2027-01-04', paid: 250000, remaining: 500000 }
  unpaid = [invoice, late, { ...invoice, id: 3, tenant_name: 'Citra', status: 'menunggu' }, { ...invoice, id: 4, tenant_name: 'Dewi', status: 'belum_bayar', due_date: addMonths(today(), 2) }]
  // Server memasukkan tagihan telat yang sudah dibayar sebagian ke dua daftar.
  handlers['GET /admin/invoices?status=sebagian&page=1'] = () => page([late])
  open('/admin/tagihan', 'owner')
  expect(await screen.findByText('Rp2.750.000')).toBeTruthy()
  expect(screen.getAllByRole('article').map((row) => within(row).getByRole('heading').textContent)).toEqual(['Citra', 'Budi', 'Sari', 'Dewi'])
  expect(screen.getByRole('link', { name: 'Periksa bukti' }).getAttribute('href')).toBe('/admin/pembayaran')
})

it('daftar yang panjang diambil sampai halaman terakhir', async () => {
  const many = Array.from({ length: 25 }, (_, i) => ({ ...invoice, id: i + 1, tenant_name: `Orang ${i + 1}` }))
  const part = (n: number) => Response.json({ data: many.slice((n - 1) * 20, n * 20), meta: { page: n, per_page: 20, total: 25 } })
  handlers['GET /admin/invoices?status=telat&page=1'] = () => part(1)
  handlers['GET /admin/invoices?status=telat&page=2'] = () => part(2)
  open('/admin/tagihan', 'owner')
  expect(await screen.findByText('belum masuk dari 25 tagihan')).toBeTruthy()
})

it('dari beranda, pembayaran dicatat dengan memilih orangnya', async () => {
  handlers['GET /admin/summary'] = () => ok({ units: 1, occupied: 1, maintenance: 0, overdue_count: 1, overdue_amount: 750000, pending_payments: 0, new_inquiries: 0, new_complaints: 0, months: [] })
  handlers['POST /admin/invoices/1/payments'] = () => {
    unpaid = []
    return ok({ id: 8 }, 201)
  }
  open('/admin', 'owner')
  await userEvent.click((await screen.findAllByRole('button', { name: 'Catat pembayaran' }))[0])
  const dialog = within(screen.getByRole('dialog'))
  await userEvent.click(await dialog.findByRole('button', { name: /Sari/ }))
  await userEvent.click(dialog.getByRole('button', { name: 'Simpan pembayaran' }))
  await waitFor(() => expect(calls).toHaveLength(1))
  expect(calls[0].body).toMatchObject({ method: 'transfer', amount: 750000 })
})

it('pemilik menambah tagihan di luar sewa', async () => {
  unpaid = []
  handlers['GET /admin/units'] = () => ok([{ id: 1, name: 'K01', occupant: { lease_id: 3, name: 'Sari' } }, { id: 2, name: 'K02', occupant: null }])
  handlers['POST /admin/invoices'] = () => ok({ id: 2 }, 201)
  open('/admin/tagihan', 'owner')
  await userEvent.click(await screen.findByRole('button', { name: 'Tambah tagihan' }))
  const dialog = within(screen.getByRole('dialog'))
  await userEvent.selectOptions(dialog.getByLabelText('Penyewa'), await dialog.findByRole('option', { name: 'K01, Sari' }))
  await userEvent.type(dialog.getByLabelText('Untuk apa'), 'Tunggakan Desember')
  await userEvent.type(dialog.getByLabelText('Jumlah (Rp)'), '450000')
  await userEvent.click(dialog.getByRole('button', { name: 'Simpan tagihan' }))
  await waitFor(() => expect(calls).toEqual([{ key: 'POST /admin/invoices', body: { lease_id: 3, description: 'Tunggakan Desember', amount: 450000, due_date: today() } }]))
})

it('saringan tagihan masuk ke alamat halaman', async () => {
  const bulan = today().slice(0, 7)
  handlers[`GET /admin/invoices?status=lunas&period=${bulan}&page=1`] = () => page([])
  handlers['GET /admin/invoices?status=lunas&page=1'] = () => page([{ ...invoice, status: 'lunas', paid: 750000, remaining: 0 }])
  const router = open('/admin/tagihan', 'owner')
  await userEvent.click(await screen.findByRole('radio', { name: 'Lunas' }))
  await userEvent.selectOptions(screen.getByLabelText('Bulan'), bulan)
  expect(router.state.location.search).toBe(`?status=lunas&bulan=${bulan}`)
  expect(await screen.findByText('Tidak ada tagihan yang cocok')).toBeTruthy()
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
  await userEvent.click(screen.getByRole('button', { name: 'Terima pembayaran' }))
  expect(calls[0].body).toEqual({ amount: 750000, note: '' })
  expect((await screen.findByRole('alert')).textContent).toBe('Sudah diperiksa.')
})

it('penyewa melihat alasan penolakan lalu mengirim bukti lagi', async () => {
  const mine: Invoice = { ...invoice, payments: [{ ...paid, status: 'ditolak', reject_reason: 'Foto buram' }] }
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
  expect((calls[0].body as FormData).get('amount')).toBe('750000')
  expect(screen.queryByText(/Foto buram/)).toBeNull()
})

it('pesan pengingat menyebut jumlah, tanggal, dan rekening', () => {
  const late = reminderMessage(invoice, bank, 'https://kosduls.com')
  expect(late).toContain('bulan Januari 2027 sebesar Rp750.000 sudah lewat jatuh tempo tanggal 5 Januari 2027')
  expect(late).toContain('BCA 1234567890 atas nama Rina')
  expect(reminderMessage({ ...invoice, status: 'belum_bayar' }, undefined, 'https://kosduls.com')).toContain('jatuh tempo tanggal 5 Januari 2027.\n\nSetelah membayar, unggah buktinya di https://kosduls.com/penyewa/tagihan')
  const partly = reminderMessage({ ...invoice, description: 'Listrik', paid: 300000, remaining: 450000, tenant_has_account: false }, bank, 'https://kosduls.com')
  expect(partly).toContain('tagihan Listrik untuk Kamar 1 masih tersisa Rp450.000')
  expect(partly).toContain('lalu kirim buktinya ke nomor ini')
  expect(partly).not.toContain('/penyewa/tagihan')
})

it('daftar bulan melewati pergantian tahun', () => {
  const periods = recentPeriods('2026-12-31')
  expect([periods[0], periods[1], periods[12]]).toEqual(['2027-01', '2026-12', '2026-01'])
  expect(formatPeriod(periods[0])).toBe('Januari 2027')
})

it('jatuh tempo ditulis dalam bahasa sehari-hari', () => {
  const at = (date: string) => dueText(date, '2026-12-30')
  expect([at('2026-12-27'), at('2026-12-30'), at('2026-12-31'), at('2027-01-04'), at('2027-02-10')]).toEqual([
    'Telat 3 hari', 'Jatuh tempo hari ini', 'Jatuh tempo besok', 'Jatuh tempo 5 hari lagi', 'Jatuh tempo 10 Februari 2027',
  ])
})
