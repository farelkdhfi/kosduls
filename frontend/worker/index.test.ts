// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest'
import worker from './index'

afterEach(() => vi.unstubAllGlobals())

it('meneruskan permintaan dan menimpa header yang dipalsukan', async () => {
  const send = vi.fn<(request: Request) => Promise<Response>>(async () => new Response('ok', { headers: { 'Set-Cookie': 'a=b' } }))
  vi.stubGlobal('fetch', send)
  const res = await worker.fetch(
    new Request('https://kosduls.test/api/v1/auth/login?x=1', {
      method: 'POST',
      body: '{"a":1}',
      headers: { 'CF-Connecting-IP': '203.0.113.7', 'X-Kosduls-Client-IP': '1.1.1.1', 'X-Kosduls-Proxy-Secret': 'tebakan' },
    }),
    { BACKEND_URL: 'https://api.test', PROXY_SECRET: 'rahasia' },
  )
  const sent = send.mock.calls[0][0]
  expect(sent.url).toBe('https://api.test/api/v1/auth/login?x=1')
  expect(sent.method).toBe('POST')
  expect(await sent.text()).toBe('{"a":1}')
  expect(sent.headers.get('X-Kosduls-Client-IP')).toBe('203.0.113.7')
  expect(sent.headers.get('X-Kosduls-Proxy-Secret')).toBe('rahasia')
  expect(res.headers.get('Set-Cookie')).toBe('a=b')
})

it('halaman tunggu dari hosting diubah menjadi pesan yang dimengerti website', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>Loading</html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } })))
  const res = await worker.fetch(new Request('https://kosduls.test/api/v1/units'), { BACKEND_URL: 'https://api.test' })
  expect(res.status).toBe(503)
  expect(await res.json()).toMatchObject({ error: { code: 'backend_starting' } })
})

it('menjelaskan kalau backend mati', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('gagal')))
  const res = await worker.fetch(new Request('https://kosduls.test/api/v1/units'), { BACKEND_URL: 'https://api.test' })
  expect(res.status).toBe(502)
  expect(await res.json()).toMatchObject({ error: { code: 'backend_unavailable' } })
})
