import type { ReactNode } from 'react'
import { DialogActions, DialogButton, type Look } from './DialogButton'

type Props = {
  label: ReactNode
  title: string
  text: string
  action: string
  pending: boolean
  error: Error | null
  onConfirm: (close: () => void) => void
  look?: Look
}

/** Tombol untuk tindakan yang perlu dipikirkan dulu. Selalu bertanya sebelum menjalankannya. */
export function ConfirmButton({ label, title, text, action, pending, error, onConfirm, look = 'danger' }: Props) {
  return (
    <DialogButton label={label} title={title} look={look}>
      {(close) => (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            onConfirm(close)
          }}
        >
          <p className="leading-relaxed text-muted">{text}</p>
          {error && (
            <p role="alert" className="mt-4 rounded-control bg-danger-soft px-4 py-3 font-medium text-danger">
              {error.message}
            </p>
          )}
          <div className="mt-8">
            <DialogActions close={close} pending={pending} action={action} danger={look === 'danger'} />
          </div>
        </form>
      )}
    </DialogButton>
  )
}
