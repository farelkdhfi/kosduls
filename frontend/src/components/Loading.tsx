import { useIsFetching, useIsMutating } from '@tanstack/react-query'
import { LoaderCircle } from 'lucide-react'
import { useNavigation } from 'react-router'

export const Spinner = () => <LoaderCircle className="size-5 shrink-0 animate-spin" aria-hidden="true" />

/** Garis tipis di atas layar selama halaman, data, atau simpanan sedang diproses. */
export function TopProgress() {
  const navigation = useNavigation()
  const busy = useIsFetching() + useIsMutating() > 0 || navigation.state !== 'idle'
  return (
    // Ditunda sebentar, supaya proses yang cepat tidak membuat layar berkedip.
    <div aria-hidden="true" className={`pointer-events-none fixed inset-x-0 top-0 z-50 h-1 overflow-hidden transition-opacity print:hidden ${busy ? 'opacity-100 delay-200' : 'opacity-0'}`}>
      {busy && <div className="h-full w-2/5 animate-progress rounded-full bg-sky-deep" />}
    </div>
  )
}

const bar = 'animate-pulse rounded-lg bg-surface motion-reduce:animate-none'

/** Bentuk halaman yang sedang dimuat, supaya isinya tidak melompat saat datang. */
export function Skeleton({ shape = 'list', rows = 4 }: { shape?: 'list' | 'form'; rows?: number }) {
  return (
    <div role="status" className="grid gap-4">
      <span className="sr-only">Memuat...</span>
      {shape === 'form' ? (
        <div className="grid gap-7 rounded-card bg-white p-6 md:p-8">
          {[0, 1, 2, 3].map((n) => (
            <div key={n}>
              <div className={`${bar} h-4 w-32`} />
              <div className={`${bar} mt-3 h-12`} />
            </div>
          ))}
        </div>
      ) : (
        Array.from({ length: rows }, (_, n) => (
          <div key={n} className="flex items-center gap-4 rounded-card bg-white p-6">
            <div className="grid flex-1 gap-3">
              <div className={`${bar} h-5 w-1/2`} />
              <div className={`${bar} h-4 w-3/4`} />
            </div>
            <div className={`${bar} h-11 w-28`} />
          </div>
        ))
      )}
    </div>
  )
}
