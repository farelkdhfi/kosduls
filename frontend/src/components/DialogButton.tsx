import { useCallback, useId, useRef, type ReactNode } from 'react'

const looks = {
  primary: 'bg-ink text-white hover:bg-ink/85',
  quiet: 'bg-surface hover:bg-line',
  danger: 'text-danger hover:bg-danger-soft',
}

type Props = { label: string; title: string; look?: keyof typeof looks; children: (close: () => void) => ReactNode }

/** Tombol yang membuka formulir kecil di atas halaman. */
export function DialogButton({ label, title, look = 'quiet', children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  const close = useCallback(() => dialog.current?.close(), [])
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className={`min-h-11 rounded-control px-4 text-sm font-semibold transition-colors ${looks[look]}`}>
        {label}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={id}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(28rem,calc(100vw-2rem))] overflow-y-auto rounded-card bg-white p-6 text-ink backdrop:bg-ink/50 md:p-8"
      >
        <h2 id={id} className="mb-6 text-xl font-semibold">
          {title}
        </h2>
        {/* oxlint-disable-next-line react/refs -- close hanya dipanggil saat tombol ditekan */}
        {children(close)}
      </dialog>
    </>
  )
}

export function DialogActions({ close, pending, action, danger = false }: { close: () => void; pending: boolean; action: string; danger?: boolean }) {
  return (
    <div className="flex flex-wrap justify-end gap-3">
      <button type="button" onClick={close} className="min-h-11 rounded-control bg-surface px-5 text-sm font-semibold">
        Kembali
      </button>
      <button type="submit" disabled={pending} className={`min-h-11 rounded-control px-5 text-sm font-semibold text-white disabled:opacity-60 ${danger ? 'bg-danger' : 'bg-ink'}`}>
        {pending ? 'Tunggu sebentar...' : action}
      </button>
    </div>
  )
}
