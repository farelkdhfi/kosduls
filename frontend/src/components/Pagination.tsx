export function Pagination({ page, pages, onChange }: { page: number; pages: number; onChange: (page: number) => void }) {
  if (pages <= 1) return null
  const button = 'min-h-11 rounded-control border border-line px-3 text-sm font-semibold transition-colors sm:px-5 enabled:hover:border-ink disabled:opacity-40'
  return (
    <nav aria-label="Halaman hasil" className="mt-12 flex items-center justify-between gap-2 sm:gap-4">
      <button type="button" className={button} disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Sebelumnya
      </button>
      <span className="text-center text-sm text-muted">
        Halaman {page} dari {pages}
      </span>
      <button type="button" className={button} disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Berikutnya
      </button>
    </nav>
  )
}
