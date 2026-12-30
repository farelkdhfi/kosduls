import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { addMonths, dueDayFrom, formatDate, lastDayOf, periodsBetween, today } from '../../lib/dates'
import { createQueryClient, meKey } from '../../lib/queryClient'
import type { Inquiry, Settings, Tenant } from '../../lib/tenancy'
import { firstInvoice } from '../../lib/firstInvoice'
import { hideToast } from '../../lib/toast'
import { routes } from '../../routes'

let handlers: Record<string, (body: unknown) => Response>
let settings: Settings
const calls: { key: string; body: unknown }[] = []
const ok = (data: unknown, status = 200) => Response.json({ data }, { status })
const page = (data: unknown[]) => Response.json({ data, meta: { page: 1, per_page: 20, total: data.length } })
const fail = (status: number, message: string, fields?: object) => Response.json({ error: { code: 'x', message, fields } }, { status })

const inquiry: Inquiry = {
  id: 7, type: 'survei', status: 'baru', name: 'Sari', phone: '6281234567890', preferred_date: '2027-01-05', message: 'Sore ya', owner_note: '',
  created_at: '2026-12-29T10:00:00Z', unit_id: 3, unit_name: 'Kamar 1', property_name: 'Kos Melati',
}
const tenant: Tenant = { id: 9, name: 'Sari', email: 'sari@contoh.id', phone: '6281234567890', is_active: true, has_logged_in: false, leases: [] }

beforeEach(() => {
  calls.length = 0
  settings = {
    whatsapp: '6281200000000', default_due_day: null, default_deposit: 500000, invoice_lead_days: 7, bank_name: '', bank_account_number: '', bank_account_name: '',
  }
  handlers = {
    'GET /admin/settings': () => ok(settings),
    'GET /admin/available-units': () => ok([{ id: 3, name: 'Kamar 1', property_name: 'Kos Melati', property_type: 'kos', monthly_price: 850000 }]),
    'GET /admin/tenants/9': () => ok(tenant),
    'GET /site': () => ok({ whatsapp: settings.whatsapp }),
  }
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('fetch', vi.fn(async (path: string, init: RequestInit) => {
    const key = `${init.method} ${path.replace('/api/v1', '')}`
    const body = init.body ? JSON.parse(String(init.body)) : undefined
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

const open = (path: string, owner = true) => {
  const client = createQueryClient()
  if (owner) client.setQueryData(meKey, { id: 1, name: 'Bu Rina', email: 'rina@contoh.id', role: 'owner', must_change_password: false })
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  return router
}

it('pengunjung mengajukan survei dari halaman hunian', async () => {
  handlers['GET /units/kamar-1'] = () =>
    ok({
      slug: 'kamar-1', name: 'Kamar 1', monthly_price: 850000, size_m2: 9, status: 'tersedia', cover_url: null, facilities: [], description: '', photos: [],
      property: { slug: 'm', name: 'Kos Melati', type: 'kos', occupant_policy: 'putri', city: 'Tasikmalaya', latitude: null, longitude: null, description: '', address: 'Jl. A', rules: [] },
    })
  handlers['POST /inquiries'] = (body) => ((body as { phone: string }).phone ? ok({ status: 'baru' }, 201) : fail(422, 'x', { phone: 'Isi nomor yang lengkap.' }))
  open('/hunian/kamar-1', false)
  await userEvent.click(await screen.findByRole('button', { name: 'Ajukan survei atau booking' }))
  const dialog = within(screen.getByRole('dialog'))
  await userEvent.type(dialog.getByLabelText('Nama'), 'Sari')
  await userEvent.type(dialog.getByLabelText('Tanggal datang'), today())
  await userEvent.click(dialog.getByRole('button', { name: 'Kirim permintaan' }))
  expect(await dialog.findByText('Isi nomor yang lengkap.')).toBeTruthy()

  await userEvent.type(dialog.getByLabelText('Nomor WhatsApp'), '0812 3456 7890')
  await userEvent.click(dialog.getByRole('button', { name: 'Kirim permintaan' }))
  expect((await dialog.findByRole('status')).textContent).toContain('0812 3456 7890')
  expect(calls[1].body).toEqual({ unit_slug: 'kamar-1', type: 'survei', name: 'Sari', phone: '0812 3456 7890', preferred_date: today(), message: '' })
  expect(screen.getByRole('link', { name: 'Tanya lewat WhatsApp' }).getAttribute('href')).toContain('wa.me/6281200000000')
})

it('permintaan yang jadi menyewa langsung diteruskan ke formulir penyewa', async () => {
  handlers['GET /admin/inquiries?status=baru&page=1'] = () => page([inquiry])
  handlers['PATCH /admin/inquiries/7'] = () => new Response(null, { status: 204 })
  handlers['POST /admin/tenants'] = () => ok({ id: 9, temporary_password: 'abcd-efgh-jkmn' }, 201)
  handlers['POST /admin/leases'] = () => ok({ id: 1 }, 201)
  const router = open('/admin/permintaan')
  await userEvent.click(await screen.findByRole('button', { name: 'Tambah catatan' }))
  await userEvent.type(screen.getByLabelText('Catatan untuk diri sendiri'), 'Jam 4')
  await userEvent.click(screen.getByRole('button', { name: 'Jadi menyewa' }))
  expect(calls[0].body).toEqual({ status: 'diterima', owner_note: 'Jam 4' })

  expect(((await screen.findByLabelText('Nama')) as HTMLInputElement).value).toBe('Sari')
  expect((screen.getByLabelText('Kamar atau rumah') as HTMLSelectElement).value).toBe('3')
  expect((screen.getByLabelText('Sewa per bulan (Rp)') as HTMLInputElement).value).toBe('850.000')
  expect((screen.getByLabelText('Deposit (Rp)') as HTMLInputElement).value).toBe('500.000')
  await userEvent.click(screen.getByRole('checkbox', { name: /Buatkan akun/ }))
  await userEvent.type(screen.getByLabelText('Email'), 'sari@contoh.id')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan penyewa' }))
  expect(await screen.findByText('abcd-efgh-jkmn')).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Sari sudah menempati Kamar 1, Kos Melati' })).toBeTruthy()
  expect(JSON.stringify(router.state.location.state)).not.toContain('abcd')
  expect(calls.map((c) => c.key)).toEqual(['PATCH /admin/inquiries/7', 'POST /admin/tenants', 'POST /admin/leases'])
  expect(calls[2].body).toMatchObject({ tenant_id: 9, unit_id: 3, monthly_rent: 850000 })
})

it('permintaan yang salah dipindahkan bisa diurungkan', async () => {
  let current = inquiry
  handlers['GET /admin/inquiries?status=baru&page=1'] = () => page(current.status === 'baru' ? [current] : [])
  handlers['PATCH /admin/inquiries/7'] = (body) => {
    current = { ...current, ...(body as object) }
    return new Response(null, { status: 204 })
  }
  open('/admin/permintaan')
  await userEvent.click(await screen.findByRole('button', { name: 'Tidak jadi' }))
  expect(await screen.findByText('Tidak ada permintaan baru')).toBeTruthy()
  await userEvent.click(screen.getByRole('button', { name: 'Urungkan' }))
  expect(await screen.findByRole('heading', { name: 'Sari' })).toBeTruthy()
  expect(calls.map((c) => (c.body as Inquiry).status)).toEqual(['ditolak', 'baru'])
})

it('kalau sewanya gagal disimpan, percobaan berikutnya tidak membuat orang yang sama dua kali', async () => {
  let taken = true
  handlers['POST /admin/tenants'] = () => ok({ id: 9, temporary_password: null }, 201)
  handlers['POST /admin/leases'] = () => (taken ? fail(409, 'Hunian ini sudah ditempati. Pilih yang lain.') : ok({ id: 1 }, 201))
  open('/admin/penyewa/baru')
  await userEvent.type(await screen.findByLabelText('Nama'), 'Pak Heri')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan penyewa' }))
  expect(await screen.findByText('Pilih kamar atau rumahnya dulu.')).toBeTruthy()
  expect(calls).toHaveLength(0)

  await userEvent.selectOptions(screen.getByLabelText('Kamar atau rumah'), '3')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan penyewa' }))
  expect((await screen.findByRole('alert')).textContent).toBe('Hunian ini sudah ditempati. Pilih yang lain.')
  expect(screen.getByText(/Data Pak Heri sudah tersimpan/)).toBeTruthy()
  taken = false
  await userEvent.click(screen.getByRole('button', { name: 'Simpan penyewa' }))
  expect(await screen.findByRole('heading', { name: 'Pak Heri sudah menempati Kamar 1, Kos Melati' })).toBeTruthy()
  expect(calls.map((c) => c.key)).toEqual(['POST /admin/tenants', 'POST /admin/leases', 'POST /admin/leases'])
  expect(calls[0].body).toEqual({ name: 'Pak Heri', email: '', phone: '' })
})

const month = today().slice(0, 7)
it.each([
  [null, '12'],
  [5, '5'],
])('jatuh tempo mengikuti pengaturan pemilik (%s)', async (setting, expected) => {
  settings.default_due_day = setting
  handlers['POST /admin/leases'] = () => ok({ id: 1 }, 201)
  open('/admin/penyewa/9')
  await userEvent.selectOptions(await screen.findByLabelText('Kamar atau rumah'), '3')
  const date = screen.getByLabelText('Tanggal masuk')
  await userEvent.clear(date)
  await userEvent.type(date, `${month}-12`)
  expect((screen.getByLabelText('Jatuh tempo tiap bulan') as HTMLSelectElement).value).toBe(expected)
  await userEvent.click(screen.getByRole('button', { name: 'Mulai sewa' }))
  await waitFor(() => expect(calls).toHaveLength(1))
  expect(calls[0].body).toEqual({ tenant_id: 9, unit_id: 3, start_date: `${month}-12`, billing_start: month, monthly_rent: 850000, deposit: 500000, due_day: Number(expected) })
})

it('sewa lama memilih mulai ditagih bulan apa', async () => {
  handlers['POST /admin/leases'] = () => ok({ id: 1 }, 201)
  open('/admin/penyewa/9')
  await userEvent.selectOptions(await screen.findByLabelText('Kamar atau rumah'), '3')
  // Yang baru masuk bulan ini pun bisa sudah lunas, jadi bulan depan juga bisa dipilih.
  expect((screen.getByLabelText('Mulai ditagih bulan') as HTMLSelectElement).options[1].value).toBe(addMonths(`${month}-01`, 1).slice(0, 7))
  const old = `${addMonths(`${month}-01`, -3).slice(0, 7)}-29`
  const date = screen.getByLabelText('Tanggal masuk')
  await userEvent.clear(date)
  await userEvent.type(date, old)
  const billing = screen.getByLabelText('Mulai ditagih bulan') as HTMLSelectElement
  expect(billing.value).toBe(month)
  expect(billing.options[0].value).toBe(old.slice(0, 7))
  const previous = addMonths(`${month}-01`, -1).slice(0, 7)
  await userEvent.selectOptions(billing, previous)
  await userEvent.click(screen.getByRole('button', { name: 'Mulai sewa' }))
  await waitFor(() => expect(calls).toHaveLength(1))
  expect(calls[0].body).toMatchObject({ start_date: old, billing_start: previous, due_day: 29 })
})

it('penghuni gratis tidak punya harga dan jatuh tempo', async () => {
  handlers['POST /admin/leases'] = () => ok({ id: 1 }, 201)
  open('/admin/penyewa/9')
  await userEvent.selectOptions(await screen.findByLabelText('Kamar atau rumah'), '3')
  await userEvent.click(screen.getByLabelText(/Gratis, tidak ditagih/))
  expect(screen.queryByLabelText('Sewa per bulan (Rp)')).toBeNull()
  expect(screen.queryByLabelText('Jatuh tempo tiap bulan')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Mulai sewa' }))
  await waitFor(() => expect(calls).toHaveLength(1))
  expect(calls[0].body).toMatchObject({ monthly_rent: 0 })
})

it('halaman penyewa mengubah data lewat jendela, bukan formulir panjang', async () => {
  const lease = { id: 4, start_date: '2026-11-02', end_date: null, monthly_rent: 500000, deposit: 0, due_day: 2, is_active: true, unit_name: 'C02', property_id: 1, property_name: 'Kos Melati' }
  handlers['GET /admin/tenants/9'] = () => ok({ ...tenant, email: '', phone: '', leases: [lease] })
  handlers['PUT /admin/leases/4'] = () => new Response(null, { status: 204 })
  for (const status of ['menunggu', 'telat', 'sebagian', 'belum_bayar']) handlers[`GET /admin/invoices?status=${status}&q=Sari&page=1`] = () => page([])
  open('/admin/penyewa/9')
  expect(await screen.findByText('Belum punya')).toBeTruthy()
  expect(await screen.findByText('Tidak ada tagihan yang belum dibayar.')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Buat password awal/ })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Ubah sewa' }))
  const dialog = within(screen.getByRole('dialog'))
  await userEvent.selectOptions(dialog.getByLabelText('Jatuh tempo tiap bulan'), '5')
  await userEvent.click(dialog.getByRole('button', { name: 'Simpan' }))
  expect(await screen.findByText(/Perubahan sewa sudah tersimpan/)).toBeTruthy()
  expect(calls[0].body).toEqual({ monthly_rent: 500000, deposit: 0, due_day: 5 })
})

it('pemilik mengubah pengaturan', async () => {
  handlers['PUT /admin/settings'] = () => new Response(null, { status: 204 })
  open('/admin/pengaturan')
  const phone = await screen.findByLabelText('Nomor WhatsApp pemilik')
  await userEvent.clear(phone)
  await userEvent.type(phone, '0813 0000 0000')
  await userEvent.selectOptions(screen.getByLabelText('Jatuh tempo sewa baru'), '10')
  await userEvent.clear(screen.getByLabelText('Deposit sewa baru (Rp)'))
  await userEvent.type(screen.getByLabelText('Nama bank'), 'BCA')
  await userEvent.type(screen.getByLabelText('Nomor rekening'), '1234567890')
  await userEvent.type(screen.getByLabelText('Atas nama'), 'Rina')
  await userEvent.selectOptions(screen.getByLabelText('Tagihan muncul'), '3')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan pengaturan' }))
  expect(await screen.findByText('Pengaturan sudah tersimpan')).toBeTruthy()
  expect(screen.getByText('Sudah tersimpan')).toBeTruthy()
  expect(calls[0].body).toEqual({
    whatsapp: '0813 0000 0000', default_due_day: 10, default_deposit: 0, invoice_lead_days: 3, bank_name: 'BCA', bank_account_number: '1234567890', bank_account_name: 'Rina',
  })
})

it('tanggal tidak bergeser karena zona waktu', () => {
  expect(today(new Date('2026-12-31T17:30:00Z'))).toBe('2027-01-01')
  expect(formatDate('2027-01-01')).toBe('1 Januari 2027')
  expect(addMonths('2026-12-29', 3)).toBe('2027-03-29')
  expect([lastDayOf('2027-02'), lastDayOf('2028-02'), lastDayOf('2027-12')]).toEqual(['2027-02-28', '2028-02-29', '2027-12-31'])
  expect(periodsBetween('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02'])
  expect(dueDayFrom('2027-01-31')).toBe(31)
})

it('perkiraan tagihan pertama sama dengan hitungan backend', () => {
  const first = (start: string, billingStart: string, dueDay: number) => firstInvoice({ start, billingStart, dueDay, rent: 750000 })
  expect(first('2027-01-10', '2027-01', 10)).toEqual({ month: '2027-01', due: '2027-01-10', amount: 750000, partial: false })
  // Masuk tanggal 16 dengan jatuh tempo tanggal 1: 16 dari 31 hari, dibayar saat masuk.
  expect(first('2027-01-16', '2027-01', 1)).toEqual({ month: '2027-01', due: '2027-01-16', amount: 387000, partial: true })
  // Sewa lama yang ditagih mulai Februari memakai hari terakhir bulan itu.
  expect(first('2026-11-30', '2027-02', 30)).toEqual({ month: '2027-02', due: '2027-02-28', amount: 750000, partial: false })
  expect(first('2027-03-05', '', 5).month).toBe('2027-03')
})
