// Worker ini hanya menerima alamat /api/*. File website dilayani langsung oleh
// Cloudflare. Karena API dan website berada di satu domain, cookie login bisa
// memakai SameSite dan kita tidak perlu mengatur CORS.
type Env = {
  BACKEND_URL: string
  /** Sama dengan PROXY_SECRET di backend. Diisi lewat `wrangler secret put PROXY_SECRET`. */
  PROXY_SECRET?: string
}

const fail = (status: number, code: string, message: string) => Response.json({ error: { code, message } }, { status })
const unavailable = () => fail(502, 'backend_unavailable', 'Server belum bisa dihubungi. Coba lagi sebentar.')

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!env.BACKEND_URL) return unavailable()

    const { pathname, search } = new URL(request.url)
    const headers = new Headers(request.headers)
    // Backend membatasi percobaan login per alamat IP. Dua header ini selalu
    // ditimpa, jadi pengunjung tidak bisa mengaku datang dari alamat lain.
    headers.set('X-Kosduls-Client-IP', request.headers.get('CF-Connecting-IP') ?? '')
    headers.set('X-Kosduls-Proxy-Secret', env.PROXY_SECRET ?? '')

    try {
      const res = await fetch(new Request(env.BACKEND_URL + pathname + search, new Request(request, { headers })))
      // Backend tidak pernah menjawab dengan HTML. Kalau ada, itu halaman tunggu
      // atau halaman error milik hosting, karena servernya belum menyala.
      if (res.headers.get('Content-Type')?.startsWith('text/html')) {
        await res.body?.cancel()
        return fail(503, 'backend_starting', 'Server sedang dinyalakan. Coba lagi sekitar satu menit lagi.')
      }
      return res
    } catch {
      return unavailable()
    }
  },
}
