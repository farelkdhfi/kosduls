import { useId, useRef, type ReactNode } from 'react'

type Props = {
  label: ReactNode
  title: string
  text: string
  action: string
  pending: boolean
  error: Error | null
  onConfirm: () => void
}

/** Tombol untuk tindakan yang tidak bisa dibatalkan. Selalu bertanya dulu. */
export function ConfirmButton({ label, title, text, action, pending, error, onConfirm }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="min-h-11 rounded-control px-3 text-sm font-semibold text-danger transition-colors hover:bg-danger-soft"
      >
        {label}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={id}
        className="m-auto w-[min(28rem,calc(100vw-2.5rem))] rounded-card bg-white p-6 text-ink backdrop:bg-ink/50 md:p-8"
      >
        <h2 id={id} className="text-xl font-semibold">
          {title}
        </h2>
        <p className="mt-3 leading-relaxed text-muted">{text}</p>
        {error && (
          <p role="alert" className="mt-4 rounded-control bg-danger-soft px-4 py-3 font-medium text-danger">
            {error.message}
          </p>
        )}
        <div className="mt-8 flex flex-wrap justify-end gap-3">
          <button type="button" onClick={() => dialog.current?.close()} className="min-h-11 rounded-control bg-surface px-5 text-sm font-semibold">
            Batal
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={onConfirm}
            className="min-h-11 rounded-control bg-danger px-5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {pending ? 'Tunggu sebentar...' : action}
          </button>
        </div>
      </dialog>
    </>
  )
}
