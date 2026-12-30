import { useState, type ReactNode } from 'react'
import { Dialog } from './Dialog'
import { Spinner } from './Loading'

const looks = {
  primary: 'bg-ink text-white hover:bg-ink/85',
  quiet: 'bg-surface hover:bg-line',
  plain: 'bg-white hover:bg-line',
  danger: 'text-danger hover:bg-danger-soft',
}
export type Look = keyof typeof looks

type Props = {
  label: ReactNode
  title: string
  look?: Look
  children: (close: () => void) => ReactNode
}

/** Tombol yang membuka jendela. Isinya dibuat baru setiap dibuka, jadi tidak ada isian lama yang tertinggal. */
export function DialogButton({ label, title, look = 'quiet', children }: Props) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-4 text-sm font-semibold transition-colors ${looks[look]}`}
      >
        {label}
      </button>
      {open && (
        <Dialog title={title} onClose={close}>
          {children(close)}
        </Dialog>
      )}
    </>
  )
}

export function DialogActions({ close, pending, action, danger = false }: { close: () => void; pending: boolean; action: string; danger?: boolean }) {
  return (
    <div className="flex flex-wrap justify-end gap-3">
      <button type="button" onClick={close} className="min-h-12 rounded-control bg-surface px-5 text-sm font-semibold transition-colors hover:bg-line">
        Kembali
      </button>
      <button
        type="submit"
        disabled={pending}
        className={`flex min-h-12 grow items-center justify-center gap-2 rounded-control px-5 text-sm font-semibold text-white transition-colors disabled:opacity-60 sm:grow-0 ${danger ? 'bg-danger' : 'bg-ink enabled:hover:bg-ink/85'}`}
      >
        {pending && <Spinner />}
        {pending ? 'Menyimpan...' : action}
      </button>
    </div>
  )
}
