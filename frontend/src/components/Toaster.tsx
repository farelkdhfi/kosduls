import { CircleCheck, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { hideToast, useToast, type Toast, type ToastAction } from '../lib/toast'

/** Kabar "sudah tersimpan" di atas layar, supaya tidak menutupi tombol simpan dan menu HP. */
export function Toaster() {
  const toast = useToast()
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-2 z-40 flex justify-center px-3 lg:top-5 lg:pl-[18rem] print:hidden">
      {toast && <Message key={toast.id} toast={toast} />}
    </div>
  )
}

function Message({ toast }: { toast: Toast }) {
  const [held, setHeld] = useState(false)
  // Pesan bertombol diberi waktu lebih lama. Selama disentuh atau difokus, pesannya menunggu.
  useEffect(() => {
    if (held) return
    const timer = setTimeout(hideToast, toast.action ? 9000 : 5000)
    return () => clearTimeout(timer)
  }, [held, toast.action])

  return (
    <div
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className="pointer-events-auto flex max-w-xl animate-drop items-center gap-2.5 rounded-card bg-ink py-2 pr-2 pl-4 text-white"
    >
      <CircleCheck className="size-6 shrink-0 text-sky" aria-hidden="true" />
      <p className="min-w-0 py-2 font-medium">{toast.text}</p>
      {toast.action && <Action action={toast.action} />}
      <button type="button" onClick={hideToast} aria-label="Tutup pesan" className="grid size-11 shrink-0 place-items-center rounded-control text-white/75 outline-white hover:text-white">
        <X className="size-5" aria-hidden="true" />
      </button>
    </div>
  )
}

function Action({ action }: { action: ToastAction }) {
  const look = 'flex min-h-11 shrink-0 items-center rounded-control bg-white/15 px-3 text-sm font-semibold outline-white transition-colors hover:bg-white/25'
  if ('to' in action) {
    return (
      <Link to={action.to} onClick={hideToast} className={look}>
        {action.label}
      </Link>
    )
  }
  if ('href' in action) {
    return (
      <a href={action.href} className={look}>
        {action.label}
      </a>
    )
  }
  return (
    <button
      type="button"
      onClick={() => {
        hideToast()
        action.onClick()
      }}
      className={look}
    >
      {action.label}
    </button>
  )
}
