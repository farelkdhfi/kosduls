// Worker ini hanya menerima alamat /api/*. File website dilayani langsung oleh
// Cloudflare. Karena API dan website berada di satu domain, cookie login bisa
// memakai SameSite dan kita tidak perlu mengatur CORS.
type Env = { BACKEND_URL: string }

const unavailable = () =>
  Response.json(
    { error: { code: 'backend_unavailable', message: 'Server belum bisa dihubungi. Coba lagi sebentar.' } },
    { status: 502 },
  )

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!env.BACKEND_URL) return unavailable()

    const { pathname, search } = new URL(request.url)
    try {
      return await fetch(new Request(env.BACKEND_URL + pathname + search, request))
    } catch {
      return unavailable()
    }
  },
}
