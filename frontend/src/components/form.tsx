import { Eye, EyeOff } from 'lucide-react'
import { useId, useState, type ComponentProps, type ReactNode } from 'react'
import { fieldErrors } from '../lib/api'

type FieldProps = Omit<ComponentProps<'input'>, 'id' | 'className'> & { label: string; hint?: string; error?: string; children?: ReactNode }

export function TextField({ label, hint, error, children, ...input }: FieldProps) {
  const id = useId()
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  return (
    <div>
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <div
        className={`mt-2 flex items-center rounded-control border bg-white focus-within:border-ink ${error ? 'border-danger' : 'border-line'}`}
      >
        <input
          {...input}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className="min-h-12 w-full min-w-0 rounded-control bg-transparent px-4"
        />
        {children}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="mt-2 text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-2 text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

export function PasswordField(props: Omit<FieldProps, 'type' | 'children'>) {
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOff : Eye
  return (
    <TextField {...props} type={visible ? 'text' : 'password'}>
      <button
        type="button"
        onClick={() => setVisible(!visible)}
        aria-label={`${visible ? 'Sembunyikan' : 'Lihat'} ${props.label.toLowerCase()}`}
        className="grid size-12 shrink-0 place-items-center rounded-control text-muted hover:text-ink"
      >
        <Icon className="size-5" aria-hidden="true" />
      </button>
    </TextField>
  )
}

export function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="min-h-12 rounded-control bg-ink px-6 font-semibold text-white transition-colors enabled:hover:bg-ink/85 disabled:opacity-60"
    >
      {pending ? 'Tunggu sebentar...' : children}
    </button>
  )
}

/** Pesan untuk seluruh formulir. Kesalahan per kolom sudah tampil di kolomnya. */
export function FormError({ error }: { error: Error | null }) {
  if (!error || Object.keys(fieldErrors(error)).length > 0) return null
  return (
    <p role="alert" className="rounded-control bg-danger-soft px-4 py-3 font-medium text-danger">
      {error.message}
    </p>
  )
}
