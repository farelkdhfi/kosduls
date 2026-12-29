import type { ReactNode } from 'react'
import { Link } from 'react-router'

const variants = {
  primary: 'bg-ink text-white hover:bg-ink/85',
  light: 'bg-white text-ink hover:bg-sky-soft',
  quiet: 'bg-surface text-ink hover:bg-line',
}

type Props = { to: string; variant?: keyof typeof variants; children: ReactNode }

export function ButtonLink({ to, variant = 'primary', children }: Props) {
  return (
    <Link
      to={to}
      className={`inline-flex min-h-11 items-center justify-center rounded-control px-5 text-sm font-semibold transition-colors ${variants[variant]}`}
    >
      {children}
    </Link>
  )
}
