import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'

type Props = { title: string; onClose: () => void; children: ReactNode; wide?: boolean }

/** Jendela di atas halaman. Di HP menempel di bawah layar, supaya tombolnya mudah dijangkau. */
export function Dialog({ title, onClose, children, wide = false }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const opener = useRef<Element | null>(null)
  const id = useId()

  useEffect(() => {
    opener.current ??= document.activeElement
    if (!dialog.current?.open) dialog.current?.showModal()
    return () => {
      // Setelah ditutup, keyboard dan pembaca layar kembali ke tombol yang membukanya.
      if (opener.current instanceof HTMLElement) opener.current.focus({ preventScroll: true })
    }
  }, [])

  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      onCancel={(e) => {
        // Memilih file juga mengirim "cancel" dari input di dalam jendela ini.
        if (e.target !== e.currentTarget) return
        e.preventDefault()
        onClose()
      }}
      onClose={onClose}
      className={`m-auto max-h-[calc(100dvh-2rem)] max-w-none animate-rise overflow-y-auto overscroll-contain rounded-card bg-white p-6 text-ink backdrop:bg-ink/50 max-sm:mb-0 max-sm:w-full max-sm:rounded-b-none max-sm:pb-[max(1.5rem,env(safe-area-inset-bottom))] md:p-8 ${wide ? 'sm:w-[min(34rem,calc(100vw-2rem))]' : 'sm:w-[min(28rem,calc(100vw-2rem))]'}`}
    >
      <div className="mb-5 flex items-start justify-between gap-4">
        <h2 id={id} className="pt-1.5 text-xl font-semibold">
          {title}
        </h2>
        <button type="button" onClick={onClose} aria-label="Tutup" className="-mt-1 -mr-2 grid size-11 shrink-0 place-items-center rounded-control text-muted transition-colors hover:bg-surface hover:text-ink">
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      {children}
    </dialog>
  )
}
