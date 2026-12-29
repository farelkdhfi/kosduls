import { expect, it } from 'vitest'
import { formatRupiah, formatShortPrice } from './catalog'
import { countActive, readFilters, toApiQuery, writeFilters } from './filters'
import { whatsAppLink } from './site'

const read = (query: string) => readFilters(new URLSearchParams(query))

it('filter tetap sama setelah ditulis ke alamat dan dibaca lagi', () => {
  const query = 'q=melati&tipe=kos&penghuni=putri&min=500000&maks=900000&fasilitas=ac%2Cwifi&tersedia=ya&urut=termurah&tampilan=peta&hal=2'
  expect(writeFilters(read(query)).toString()).toBe(query)
  expect(countActive(read(query))).toBe(7)
})

it('nilai yang tidak dikenal diabaikan', () => {
  expect(writeFilters(read('tipe=apartemen&min=murah&maks=-5&fasilitas=<b>&hal=0&urut=x')).toString()).toBe('')
})

it('diterjemahkan ke parameter API', () => {
  expect(toApiQuery(read('tipe=kos&tersedia=ya&urut=termahal&hal=3'))).toBe('type=kos&available=true&sort=price_desc&page=3&per_page=12')
  expect(toApiQuery(read('tampilan=peta'))).toContain('per_page=50')
})

it('harga ditulis dengan format Indonesia', () => {
  expect(formatRupiah(750000)).toBe('Rp750.000')
  expect(formatShortPrice(750000)).toBe('750rb')
  expect(formatShortPrice(1250000)).toBe('1,25jt')
})

it('tautan WhatsApp hanya ada kalau nomornya diisi', () => {
  expect(whatsAppLink('Halo', '')).toBeNull()
  expect(whatsAppLink('Halo, Kamar 1?', '6281')).toBe('https://wa.me/6281?text=Halo%2C%20Kamar%201%3F')
})
