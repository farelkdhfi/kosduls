/** Jumlah yang menunggu ditangani. Tidak tampil kalau nol. */
export function CountBadge({ count, className = '' }: { count: number; className?: string }) {
  if (count === 0) return null
  return (
    <span className={`grid h-6 min-w-6 place-items-center rounded-full bg-danger px-1.5 text-xs font-bold text-white tabular-nums ${className}`}>
      {count > 99 ? '99+' : count}
      <span className="sr-only"> perlu diurus</span>
    </span>
  )
}
