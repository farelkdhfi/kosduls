import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../lib/api'
import { PageTitle } from './PageTitle'
import { ActionButton } from './Notice'

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="mb-4 inline-flex items-center gap-2 rounded py-1 text-sm font-semibold text-muted transition-colors hover:text-ink">
      <ArrowLeft className="size-4" aria-hidden="true" />
      {children}
    </Link>
  )
}

export function Card({ children }: { children: ReactNode }) {
  return <div className="rounded-card bg-white p-6 md:p-8 print:p-0">{children}</div>
}

/** Tampilan saat data halaman pemilik masih dimuat atau gagal dimuat. */
export function AdminState({ title, error, onRetry }: { title: string; error: Error | null; onRetry: () => void }) {
  const missing = error instanceof ApiError && error.status === 404
  return (
    <>
      <PageTitle title={title} />
      <div className="mt-8">
        <Card>
          {error ? (
            <>
              <p role="alert" className="mb-6 font-medium">
                {error.message}
              </p>
              {!missing && <ActionButton onClick={onRetry}>Coba lagi</ActionButton>}
            </>
          ) : (
            <p role="status" className="text-muted">
              Memuat...
            </p>
          )}
        </Card>
      </div>
    </>
  )
}
