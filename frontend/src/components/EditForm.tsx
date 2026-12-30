import { Check } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useBlocker } from 'react-router'
import { fieldErrors } from '../lib/api'
import { DialogActions } from './DialogButton'
import { Dialog } from './Dialog'
import { FormError, SubmitButton } from './form'

type Props = {
  children: ReactNode
  action: string
  pending: boolean
  error: Error | null
  /** Panggil `saved` setelah server menjawab berhasil, sebelum pindah halaman. */
  onSave: (form: FormData, saved: () => void, button: string) => void
  /** Pilihan yang disimpan di luar formulir, misalnya titik di peta. */
  extra?: unknown
  /** Data baru belum pernah tersimpan, jadi tidak ada tulisan "sudah tersimpan". */
  isNew?: boolean
  secondAction?: string
}

/** Formulir satu halaman. Keadaan simpannya selalu terlihat, dan perubahan tidak hilang tanpa bertanya. */
export function EditForm({ children, action, pending, error, onSave, extra, isNew = false, secondAction }: Props) {
  const form = useRef<HTMLFormElement>(null)
  const start = useRef('')
  const [dirty, setDirty] = useState(false)
  const unsaved = useRef(false)
  // Kesalahan yang isiannya sudah diubah tidak perlu diingatkan lagi.
  const [corrected, setCorrected] = useState<Error | null>(null)
  const outside = JSON.stringify(extra ?? null)

  const read = useCallback(() => JSON.stringify([...new FormData(form.current!)].filter(([, v]) => typeof v === 'string')) + outside, [outside])
  const compare = useCallback(() => {
    unsaved.current = read() !== start.current
    setDirty(unsaved.current)
  }, [read])

  useEffect(() => {
    if (start.current) compare()
    else start.current = read()
  }, [compare, read])

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  // Kolom yang salah bisa berada jauh di atas tombol simpan.
  useEffect(() => {
    if (error) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [error])

  const blocker = useBlocker(({ currentLocation, nextLocation }) => unsaved.current && currentLocation.pathname !== nextLocation.pathname)
  const invalid = error !== corrected && Object.keys(fieldErrors(error)).length > 0

  return (
    <>
      <form
        ref={form}
        noValidate
        onInput={() => {
          compare()
          setCorrected(error)
        }}
        onSubmit={(e) => {
          e.preventDefault()
          const sent = read()
          const button = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value ?? ''
          onSave(
            new FormData(e.currentTarget),
            () => {
              start.current = sent
              unsaved.current = false
              setDirty(false)
            },
            button,
          )
        }}
      >
        <div className="grid gap-6">{children}</div>
        <div className={`mt-6 grid gap-3 rounded-card border border-line bg-white p-3 ${isNew || dirty || error ? 'sticky bottom-20 z-20 lg:bottom-4' : ''}`}>
          <FormError error={error} />
          <div className="flex flex-wrap items-center justify-end gap-3">
            <p role="status" className={`mr-auto flex empty:hidden items-center gap-2 px-2 text-sm font-medium ${invalid ? 'text-danger' : 'text-muted'}`}>
              {invalid ? (
                'Ada isian yang perlu diperbaiki'
              ) : dirty ? (
                'Belum disimpan'
              ) : (
                !isNew && (
                  <>
                    <Check className="size-5 text-sky-deep" aria-hidden="true" />
                    Sudah tersimpan
                  </>
                )
              )}
            </p>
            {secondAction && (
              <button type="submit" value="lagi" disabled={pending} className="min-h-12 rounded-control bg-surface px-5 text-sm font-semibold transition-colors hover:bg-line disabled:opacity-60">
                {secondAction}
              </button>
            )}
            <SubmitButton pending={pending} disabled={!isNew && !dirty} pendingText="Menyimpan...">
              {action}
            </SubmitButton>
          </div>
        </div>
      </form>
      {blocker.state === 'blocked' && (
        <Dialog title="Perubahan belum disimpan" onClose={() => blocker.reset()}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              blocker.proceed()
            }}
          >
            <p className="mb-8 leading-relaxed text-muted">Kalau halaman ini ditinggalkan sekarang, yang baru kamu isi akan hilang.</p>
            <DialogActions close={() => blocker.reset()} pending={false} action="Tinggalkan" danger />
          </form>
        </Dialog>
      )}
    </>
  )
}
