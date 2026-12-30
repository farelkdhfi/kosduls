import { useIsFetching, useIsMutating } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { serverMayBeAsleep } from '../lib/api'

/** Memberi tahu pengunjung kalau jawaban lama karena server baru dinyalakan. */
export function WakingNotice() {
  const waiting = useIsFetching() + useIsMutating() > 0
  return waiting ? <SlowNotice /> : null
}

function SlowNotice() {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(serverMayBeAsleep()), 4000)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center p-4">
      {slow && (
        <p className="max-w-md rounded-card bg-ink px-5 py-4 text-sm leading-relaxed text-white">
          Server sedang dinyalakan, biasanya sekitar satu menit. Biarkan halaman ini terbuka, setelah itu akan cepat kembali.
        </p>
      )}
    </div>
  )
}
