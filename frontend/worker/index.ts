// Worker ini hanya menerima alamat /api/*. File website dilayani langsung oleh
// Cloudflare. Karena API dan website berada di satu domain, cookie login bisa
// memakai SameSite dan kita tidak perlu mengatur CORS.
type Env = {
  BACKEND_URL: string
  /** Sama dengan PROXY_SECRET di backend. Diisi lewat `wrangler secret put PROXY_SECRET`. */
  PROXY_SECRET?: string
}

const unavailable = () =>
  Response.json(
    { error: { code: 'backend_unavailable', message: 'Server belum bisa dihubungi. Coba lagi sebentar.' } },
    { status: 502 },
  )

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
      return await fetch(new Request(env.BACKEND_URL + pathname + search, new Request(request, { headers })))
    } catch {
      return unavailable()
    }
  },
}
