import type { ReactNode } from 'react'
import { Link } from 'react-router'

const variants = {
  primary: 'bg-ink text-white hover:bg-ink/85',
  light: 'bg-white text-ink hover:bg-sky-soft',
  quiet: 'bg-surface text-ink hover:bg-line',
}

type Props = { to: string; state?: unknown; variant?: keyof typeof variants; children: ReactNode }

export function ButtonLink({ to, state, variant = 'primary', children }: Props) {
  return (
    <Link
      to={to}
      state={state}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-5 text-sm font-semibold transition-colors ${variants[variant]}`}
    >
      {children}
    </Link>
  )
}

/** Tautan ke luar halaman, misalnya WhatsApp atau file kwitansi. */
export function OutLink({ href, variant = 'quiet', newTab = false, children }: { href: string; variant?: keyof typeof variants; newTab?: boolean; children: ReactNode }) {
  return (
    <a
      href={href}
      {...(newTab && { target: '_blank', rel: 'noreferrer' })}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-4 text-sm font-semibold transition-colors ${variants[variant]}`}
    >
      {children}
    </a>
  )
}
