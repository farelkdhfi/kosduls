import { Eye, EyeOff } from 'lucide-react'
import { useId, useState, type ComponentProps, type ReactNode } from 'react'
import { fieldErrors } from '../lib/api'
import { Spinner } from './Loading'

/** Pesan kesalahan hilang begitu isiannya diubah, lalu bisa muncul lagi setelah disimpan ulang. */
function useFreshError(error: string | undefined) {
  const [hidden, setHidden] = useState(false)
  if (hidden && !error) setHidden(false)
  return [hidden ? undefined : error, () => error && setHidden(true)] as const
}

type FieldProps = Omit<ComponentProps<'input'>, 'id' | 'className'> & { label: string; hint?: string; error?: string; children?: ReactNode }

export function TextField({ label, hint, error: given, children, ...input }: FieldProps) {
  const id = useId()
  const [error, hideError] = useFreshError(given)
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  return (
    <div onChange={hideError}>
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
          className="min-h-12 w-full min-w-0 rounded-control bg-transparent px-4 file:my-2 file:mr-3 file:rounded-lg file:border-0 file:bg-surface file:px-3 file:py-1.5 file:font-semibold"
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

type AreaProps = Omit<ComponentProps<'textarea'>, 'id' | 'className'> & { label: string; hint?: string; error?: string }

export function TextArea({ label, hint, error: given, ...input }: AreaProps) {
  const id = useId()
  const [error, hideError] = useFreshError(given)
  return (
    <div onChange={hideError}>
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <textarea
        rows={4}
        {...input}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint || error ? `${id}-note` : undefined}
        className={`mt-2 block w-full rounded-control border bg-white px-4 py-3 leading-relaxed focus:border-ink ${error ? 'border-danger' : 'border-line'}`}
      />
      {(error || hint) && (
        <p id={`${id}-note`} className={`mt-2 text-sm ${error ? 'font-medium text-danger' : 'text-muted'}`}>
          {error || hint}
        </p>
      )}
    </div>
  )
}

type SelectProps = Omit<ComponentProps<'select'>, 'id' | 'className'> & { label: string; hint?: string; error?: string }

export function SelectField({ label, hint, error: given, children, ...input }: SelectProps) {
  const id = useId()
  const [error, hideError] = useFreshError(given)
  return (
    <div onChange={hideError}>
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <select
        {...input}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint || error ? `${id}-note` : undefined}
        className={`mt-2 block min-h-12 w-full cursor-pointer rounded-control border bg-white px-3 focus:border-ink ${error ? 'border-danger' : 'border-line'}`}
      >
        {children}
      </select>
      {(error || hint) && (
        <p id={`${id}-note`} className={`mt-2 text-sm ${error ? 'font-medium text-danger' : 'text-muted'}`}>
          {error || hint}
        </p>
      )}
    </div>
  )
}


/** Kolom rupiah dengan titik ribuan. Baca nilainya dengan `readNumber`. */
export function MoneyField({ defaultValue, ...props }: Omit<FieldProps, 'type' | 'defaultValue' | 'children'> & { defaultValue?: number }) {
  return (
    <TextField
      {...props}
      inputMode="numeric"
      autoComplete="off"
      defaultValue={defaultValue?.toLocaleString('id-ID')}
      onInput={(e) => {
        const digits = e.currentTarget.value.replace(/\D/g, '').slice(0, 10)
        e.currentTarget.value = digits && Number(digits).toLocaleString('id-ID')
      }}
    />
  )
}

export function CheckField({ label, hint, ...input }: Omit<ComponentProps<'input'>, 'type' | 'className'> & { label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input {...input} type="checkbox" className="mt-0.5 size-5 shrink-0 cursor-pointer accent-ink" />
      <span>
        <span className="font-semibold">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
    </label>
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

type SubmitProps = { pending: boolean; children: ReactNode; pendingText?: string; disabled?: boolean }

export function SubmitButton({ pending, children, pendingText = 'Tunggu sebentar...', disabled = false }: SubmitProps) {
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className="flex min-h-12 items-center justify-center gap-2 rounded-control bg-ink px-6 font-semibold text-white transition-colors enabled:hover:bg-ink/85 disabled:opacity-60"
    >
      {pending && <Spinner />}
      {pending ? pendingText : children}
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
