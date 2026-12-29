import type { ReactNode } from 'react'

/** Kotak untuk keadaan kosong dan gagal. Selalu sertakan langkah berikutnya di `children`. */
export function Notice({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="rounded-card bg-surface p-8 md:p-12">
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="mt-2 max-w-[60ch] leading-relaxed text-muted">{text}</p>
      {children && <div className="mt-6">{children}</div>}
    </div>
  )
}

export function ActionButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="min-h-11 rounded-control bg-ink px-5 text-sm font-semibold text-white transition-colors hover:bg-ink/85">
      {children}
    </button>
  )
}
