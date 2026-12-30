import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../lib/api'
import { Skeleton } from './Loading'
import { ActionButton } from './Notice'
import { PageTitle } from './PageTitle'

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="-ml-2 mb-3 inline-flex min-h-11 items-center gap-2 rounded-control px-2 text-sm font-semibold text-muted transition-colors hover:text-ink">
      <ArrowLeft className="size-5" aria-hidden="true" />
      {children}
    </Link>
  )
}

export function Card({ children }: { children: ReactNode }) {
  return <div className="rounded-card bg-white p-5 sm:p-6 md:p-8 print:p-0">{children}</div>
}

/** Daftar yang kosong selalu menjelaskan apa yang bisa dilakukan berikutnya. */
export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-card bg-white px-6 py-10 text-center">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children && <p className="mx-auto mt-2 max-w-[48ch] leading-relaxed text-muted">{children}</p>}
      {action && <div className="mt-6 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  )
}

export function LoadFailed({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const missing = error instanceof ApiError && error.status === 404
  return (
    <Card>
      <p role="alert" className="font-medium">
        {error.message}
      </p>
      {!missing && (
        <div className="mt-6">
          <ActionButton onClick={onRetry}>Coba lagi</ActionButton>
        </div>
      )}
    </Card>
  )
}

/** Isi daftar yang sedang diganti saringannya dibuat redup, supaya jelas belum yang terbaru. */
export function Refreshing({ when, children }: { when: boolean; children: ReactNode }) {
  return (
    <div aria-busy={when} className={`transition-opacity ${when ? 'pointer-events-none opacity-50' : ''}`}>
      {children}
    </div>
  )
}

type StateProps = { title: string; error: Error | null; onRetry: () => void; shape?: 'list' | 'form' }

/** Tampilan saat data halaman masih dimuat atau gagal dimuat. */
export function AdminState({ title, error, onRetry, shape }: StateProps) {
  return (
    <div className="max-w-4xl">
      <PageTitle title={title} />
      <div className="mt-8">{error ? <LoadFailed error={error} onRetry={onRetry} /> : <Skeleton shape={shape} />}</div>
    </div>
  )
}
