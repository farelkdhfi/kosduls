import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { ApiError } from './api'

/** Data akun yang sedang login. `null` berarti belum login. */
export const meKey = ['me']

export function createQueryClient() {
  // Sesi bisa berakhir di tengah jalan. Jawaban "not_logged_in" dari API mana pun
  // mengosongkan data akun, lalu RequireRole mengarahkan ke halaman login.
  const onError = (error: Error) => {
    if (error instanceof ApiError && error.code === 'not_logged_in') client.setQueryData(meKey, null)
  }
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      // Bawaannya, permintaan ditahan tanpa pesan selama internet putus. Lebih
      // baik langsung gagal, supaya pengunjung tahu apa yang terjadi.
      mutations: { networkMode: 'always' },
      queries: {
        networkMode: 'always',
        staleTime: 60_000,
        // Kesalahan 4xx tidak akan sembuh dengan mencoba lagi.
        retry: (count, error) => count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
      },
    },
  })
  return client
}
