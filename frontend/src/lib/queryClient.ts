import { QueryClient } from '@tanstack/react-query'
import { ApiError } from './api'

export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        // Kesalahan 4xx tidak akan sembuh dengan mencoba lagi.
        retry: (count, error) => count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
      },
    },
  })
