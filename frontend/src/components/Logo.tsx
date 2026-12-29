import { Link } from 'react-router'

export function Logo({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5 rounded-lg text-xl font-bold tracking-tight">
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
        <rect width="32" height="32" rx="9" className="fill-ink" />
        <path d="M9 25V10a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v15z" fill="#fff" />
        <path d="M13 25V12h6v13z" className="fill-sky" />
      </svg>
      kosduls
    </Link>
  )
}
