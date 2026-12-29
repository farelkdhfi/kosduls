import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from './api'

const reply = (body: BodyInit | null, status = 200) =>
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status })))

afterEach(() => vi.unstubAllGlobals())

describe('api', () => {
  it('mengembalikan isi data', async () => {
    reply('{"data":[{"id":1}]}')
    await expect(api('/facilities')).resolves.toEqual([{ id: 1 }])
    expect(fetch).toHaveBeenCalledWith('/api/v1/facilities', expect.objectContaining({ method: 'GET' }))
  })

  it('meneruskan pesan dan kolom yang salah dari backend', async () => {
    reply('{"error":{"code":"invalid","message":"Cek lagi","fields":{"phone":"Wajib diisi"}}}', 422)
    await expect(api('/inquiries', { method: 'POST', body: {} })).rejects.toMatchObject({
      status: 422,
      code: 'invalid',
      fields: { phone: 'Wajib diisi' },
    })
  })

  it('menangani jawaban yang bukan JSON', async () => {
    reply('<html>Bad gateway</html>', 502)
    await expect(api('/facilities')).rejects.toMatchObject({ status: 502, code: 'unexpected_response' })
  })

  it('menangani jawaban kosong', async () => {
    reply(null, 204)
    await expect(api('/sessions', { method: 'DELETE' })).resolves.toBeUndefined()
  })

  it('menangani koneksi putus', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await expect(api('/facilities')).rejects.toMatchObject({ code: 'network_error' })
  })
})
