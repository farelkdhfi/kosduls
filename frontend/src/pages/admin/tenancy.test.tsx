import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { addMonths, dueDayFrom, formatDate, lastDayOf, periodsBetween, today } from '../../lib/dates'
import { createQueryClient, meKey } from '../../lib/queryClient'
import type { Inquiry, Settings, Tenant } from '../../lib/tenancy'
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

it('permintaan yang diterima bisa langsung dijadikan penyewa', async () => {
  let current = inquiry
  handlers['GET /admin/inquiries?status=baru&page=1'] = () => page([current])
  handlers['PATCH /admin/inquiries/7'] = (body) => {
    current = { ...current, ...(body as object) }
    return new Response(null, { status: 204 })
  }
  handlers['POST /admin/tenants'] = () => ok({ id: 9, temporary_password: 'abcd-efgh-jkmn' }, 201)
  const router = open('/admin/permintaan')
  await userEvent.type(await screen.findByLabelText('Catatan untuk diri sendiri'), 'Jam 4')
  const card = within(screen.getByRole('article'))
  await userEvent.click(card.getByRole('radio', { name: 'Diterima' }))
  expect(calls[0].body).toEqual({ status: 'diterima', owner_note: 'Jam 4' })

  await userEvent.click(await screen.findByRole('link', { name: 'Jadikan penyewa' }))
  expect(((await screen.findByLabelText('Nama')) as HTMLInputElement).value).toBe('Sari')
  await userEvent.type(screen.getByLabelText('Email (boleh kosong)'), 'sari@contoh.id')
  await userEvent.click(screen.getByRole('button', { name: 'Tambah penyewa' }))
  expect(await screen.findByText('abcd-efgh-jkmn')).toBeTruthy()
  expect(JSON.stringify(router.state.location.state)).not.toContain('abcd')

  await userEvent.click(screen.getByRole('link', { name: 'Lanjut pilih huniannya' }))
  await waitFor(() => expect((screen.getByLabelText('Hunian') as HTMLSelectElement).value).toBe('3'))
  expect((screen.getByLabelText('Sewa per bulan (Rp)') as HTMLInputElement).value).toBe('850.000')
  expect((screen.getByLabelText('Deposit (Rp)') as HTMLInputElement).value).toBe('500.000')
})

const month = today().slice(0, 7)
it.each([
  [null, '12'],
  [5, '5'],
])('jatuh tempo mengikuti pengaturan pemilik (%s)', async (setting, expected) => {
  settings.default_due_day = setting
  handlers['POST /admin/leases'] = () => ok({ id: 1 }, 201)
  open('/admin/penyewa/9')
  await userEvent.selectOptions(await screen.findByLabelText('Hunian'), '3')
  const date = screen.getByLabelText('Tanggal masuk')
  await userEvent.clear(date)
  await userEvent.type(date, `${month}-12`)
  expect((screen.getByLabelText('Jatuh tempo tiap bulan') as HTMLSelectElement).value).toBe(expected)
  await userEvent.click(screen.getByRole('button', { name: 'Mulai sewa' }))
  await waitFor(() => expect(calls).toHaveLength(1))
  expect(calls[0].body).toEqual({ tenant_id: 9, unit_id: 3, start_date: `${month}-12`, billing_start: '', monthly_rent: 850000, deposit: 500000, due_day: Number(expected) })
})

it('sewa lama memilih mulai ditagih bulan apa', async () => {
  handlers['POST /admin/leases'] = () => ok({ id: 1 }, 201)
  open('/admin/penyewa/9')
  await userEvent.selectOptions(await screen.findByLabelText('Hunian'), '3')
  expect(screen.queryByLabelText('Mulai ditagih bulan')).toBeNull()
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
  await userEvent.selectOptions(await screen.findByLabelText('Hunian'), '3')
  await userEvent.click(screen.getByLabelText(/Gratis, tidak ditagih/))
  expect(screen.queryByLabelText('Sewa per bulan (Rp)')).toBeNull()
  expect(screen.queryByLabelText('Jatuh tempo tiap bulan')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Mulai sewa' }))
  await waitFor(() => expect(calls).toHaveLength(1))
  expect(calls[0].body).toMatchObject({ monthly_rent: 0 })
})

it('penyewa bisa dicatat tanpa email', async () => {
  handlers['POST /admin/tenants'] = () => ok({ id: 9, temporary_password: null }, 201)
  open('/admin/penyewa/baru')
  await userEvent.type(await screen.findByLabelText('Nama'), 'Pak Heri')
  await userEvent.click(screen.getByRole('button', { name: 'Tambah penyewa' }))
  expect(await screen.findByText(/Pak Heri sudah dicatat tanpa akun/)).toBeTruthy()
  expect(calls[0].body).toEqual({ name: 'Pak Heri', email: '', phone: '' })
  cleanup()
  handlers['GET /admin/tenants/9'] = () => ok({ ...tenant, email: '', phone: '' })
  open('/admin/penyewa/9')
  expect(await screen.findByText('Dicatat tanpa akun.')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Buat password awal/ })).toBeNull()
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
  expect(await screen.findByText('Pengaturan sudah disimpan.')).toBeTruthy()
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
