import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError } from './api'
import { meKey } from './queryClient'

export type Role = 'owner' | 'tenant'
export type User = { id: number; name: string; email: string; role: Role; must_change_password: boolean }

export const homeOf: Record<Role, string> = { owner: '/admin', tenant: '/penyewa' }
export const accountOf = (role: Role) => `${homeOf[role]}/akun`

export const useMe = () =>
  useQuery({
    queryKey: meKey,
    queryFn: async ({ signal }) => {
      try {
        return await api<User>('/auth/me', { signal })
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null
        throw error
      }
    },
  })

export function useLogin() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: { email: string; password: string }) => api<User>('/auth/login', { method: 'POST', body }),
    onSuccess: (user) => client.setQueryData(meKey, user),
  })
}

export function useLogout() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api<void>('/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      client.setQueryData(meKey, null)
      // Data milik akun lama tidak boleh tersisa untuk pengguna berikutnya.
      client.removeQueries({ predicate: (query) => query.queryKey[0] !== meKey[0] })
    },
  })
}

export function useChangePassword() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: { current_password: string; new_password: string }) => api<User>('/auth/password', { method: 'PUT', body }),
    onSuccess: (user) => client.setQueryData(meKey, user),
  })
}

/**
 * Tujuan setelah login. Isi `lanjut` berasal dari alamat halaman, jadi bisa dibuat
 * orang lain. Hanya halaman milik peran ini di website sendiri yang diterima.
 */
export function afterLogin(user: User, next: string | null) {
  const home = homeOf[user.role]
  if (user.must_change_password) return accountOf(user.role)
  if (!next?.startsWith('/')) return home
  const url = URL.parse(next, location.origin)
  if (!url || url.origin !== location.origin) return home
  const inside = url.pathname === home || url.pathname.startsWith(`${home}/`)
  return inside ? url.pathname + url.search : home
}
