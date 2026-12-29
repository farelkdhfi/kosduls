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

type Body = { data?: unknown; error?: { code: string; message: string; fields?: Record<string, string> } }

/** Memanggil API Kosduls dan mengembalikan isi `data`. Selain itu, melempar ApiError. */
export async function api<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(BASE + path, {
      method: init.method ?? 'GET',
      headers: init.body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: init.signal,
    })
  } catch (cause) {
    if (init.signal?.aborted) throw cause
    throw new ApiError(0, 'network_error', 'Tidak bisa terhubung. Periksa koneksi internet, lalu coba lagi.')
  }

  if (res.status === 204) return undefined as T

  const body = (await res.json().catch(() => null)) as Body | null
  if (res.ok && body && 'data' in body) return body.data as T
  if (body?.error) throw new ApiError(res.status, body.error.code, body.error.message, body.error.fields)
  throw new ApiError(res.status, 'unexpected_response', 'Server memberi jawaban yang tidak dikenali. Coba lagi sebentar.')
}
