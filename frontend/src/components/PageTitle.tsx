import type { ReactNode } from 'react'

/** Judul halaman sekaligus judul tab browser. */
export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="max-w-2xl">
      <title>{`${title} | Kosduls`}</title>
      <h1 className="text-3xl font-medium tracking-tight md:text-4xl">{title}</h1>
      {children && <p className="mt-3 leading-relaxed text-muted">{children}</p>}
    </header>
  )
}
