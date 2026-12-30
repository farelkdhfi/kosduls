import { Link } from 'react-router'

export function Logo({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5 rounded-lg text-xl font-bold tracking-tight">
      <svg
        viewBox="0.5 0 32 32"
        className="size-8"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M15 15.1V7.5A2.5 2.5 0 0 0 12.5 5h-6A2.5 2.5 0 0 0 4 7.5V27h25v-8.4a2 2 0 0 0-.7-1.5l-6.5-5.4a2 2 0 0 0-2.6 0l-6.5 5.4a2 2 0 0 0-.7 1.5V27M18 27v-5h5v5M8 10h3M8 15h2" />
      </svg>
      kosduls
    </Link>
  )
}
