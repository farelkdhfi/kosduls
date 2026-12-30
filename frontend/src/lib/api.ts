const BASE = '/api/v1'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fields: Record<string, string>

  constructor(status: number, code: string, message: string, fields: Record<string, string> = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fields = fields
  }
}

/** Pesan per kolom formulir, misalnya { email: 'Isi email.' }. */
export const fieldErrors = (error: Error | null): Record<string, string> => (error instanceof ApiError ? error.fields : {})

export type PageMeta = { page: number; per_page: number; total: number }

type Init = { method?: string; body?: unknown; signal?: AbortSignal }
type Body = { data?: unknown; meta?: PageMeta; error?: { code: string; message: string; fields?: Record<string, string> } }

// Di paket gratis, server tidur setelah beberapa menit tanpa pengunjung dan butuh
// waktu untuk menyala lagi.
const SLEEPS_AFTER = 5 * 60_000
let lastAnswer = -Infinity

/** Benar kalau server belum menjawab apa pun belakangan ini, jadi mungkin sedang mati. */
export const serverMayBeAsleep = () => Date.now() - lastAnswer > SLEEPS_AFTER
export const isStarting = (error: Error | null) => error instanceof ApiError && error.code === 'backend_starting'

/** Memanggil API Kosduls dan mengembalikan isi `data`. Selain itu, melempar ApiError. */
export async function api<T>(path: string, init?: Init): Promise<T> {
  return (await request(path, init))?.data as T
}

/** Seperti `api`, untuk daftar yang dibagi per halaman. */
export async function apiPage<T>(path: string, init?: Init): Promise<{ data: T[]; meta: PageMeta }> {
  return (await request(path, init)) as { data: T[]; meta: PageMeta }
}

async function request(path: string, init: Init = {}): Promise<Body | undefined> {
  const isForm = init.body instanceof FormData
  let res: Response
  try {
    res = await fetch(BASE + path, {
      method: init.method ?? 'GET',
      headers: init.body === undefined || isForm ? undefined : { 'Content-Type': 'application/json' },
      body: init.body === undefined ? undefined : isForm ? (init.body as FormData) : JSON.stringify(init.body),
      signal: init.signal,
    })
  } catch (cause) {
    if (init.signal?.aborted) throw cause
    throw new ApiError(0, 'network_error', 'Tidak bisa terhubung. Periksa koneksi internet, lalu coba lagi.')
  }

  if (res.status < 500) lastAnswer = Date.now()
  if (res.status === 204) return undefined

  const body = (await res.json().catch(() => null)) as Body | null
  if (res.ok && body && 'data' in body) return body
  if (body?.error) throw new ApiError(res.status, body.error.code, body.error.message, body.error.fields)
  throw new ApiError(res.status, 'unexpected_response', 'Server memberi jawaban yang tidak dikenali. Coba lagi sebentar.')
}
