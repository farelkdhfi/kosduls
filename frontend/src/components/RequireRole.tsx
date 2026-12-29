import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { accountOf, homeOf, useMe, type Role } from '../lib/auth'
import { Logo } from './Logo'
import { ActionButton, Notice } from './Notice'

/**
 * Menampilkan halaman hanya untuk peran yang sesuai. Ini untuk kenyamanan saja:
 * data tetap dijaga backend, karena kode di browser bisa diubah siapa pun.
 */
export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { data: user, error, refetch } = useMe()
  const location = useLocation()

  if (user) {
    if (user.role !== role) return <Navigate to={homeOf[user.role]} replace />
    if (user.must_change_password && location.pathname !== accountOf(role)) return <Navigate to={accountOf(role)} replace />
    return children
  }
  if (user === null) {
    return <Navigate to={`/masuk?${new URLSearchParams({ lanjut: location.pathname + location.search })}`} replace />
  }
  return (
    <main className="shell pt-6">
      <Logo />
      <div className="mt-10">
        {error ? (
          <Notice title="Akun kamu belum bisa diperiksa" text={error.message}>
            <ActionButton onClick={() => void refetch()}>Coba lagi</ActionButton>
          </Notice>
        ) : (
          <p role="status" className="text-muted">
            Memeriksa akun...
          </p>
        )}
      </div>
    </main>
  )
}
