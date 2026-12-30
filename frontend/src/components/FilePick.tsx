import type { ReactNode } from 'react'
import { fieldErrors } from '../lib/api'

type Props = { children: ReactNode; className: string; multiple?: boolean; disabled?: boolean; onPick: (files: File[]) => void }

/** Tombol pilih gambar. Input-nya disembunyikan, tapi tetap bisa dipakai lewat keyboard. */
export function FilePick({ children, className, multiple = false, disabled = false, onPick }: Props) {
  return (
    <label className={`cursor-pointer has-disabled:cursor-wait has-disabled:opacity-60 ${className}`}>
      {children}
      <input
        type="file"
        accept="image/*"
        multiple={multiple}
        disabled={disabled}
        onChange={(e) => {
          const files = [...(e.currentTarget.files ?? [])]
          e.currentTarget.value = '' // Supaya file yang sama bisa dipilih lagi.
          if (files.length > 0) onPick(files)
        }}
        className="sr-only"
      />
    </label>
  )
}

export function UploadError({ error }: { error: Error | null }) {
  if (!error) return null
  return (
    <p role="alert" className="mt-4 rounded-control bg-danger-soft px-4 py-3 font-medium text-danger">
      {fieldErrors(error).photo ?? error.message}
    </p>
  )
}
