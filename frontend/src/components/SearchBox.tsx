import { Search } from 'lucide-react'

/** Pencarian yang dijalankan saat Enter ditekan atau kolomnya ditinggalkan. */
export function SearchBox({ label, value, onSearch }: { label: string; value: string; onSearch: (text: string) => void }) {
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault()
        onSearch(String(new FormData(e.currentTarget).get('q')).trim())
      }}
    >
      <label className="flex items-center gap-3 rounded-control border border-line bg-white px-4 focus-within:border-ink">
        <Search className="size-5 shrink-0 text-muted" aria-hidden="true" />
        <span className="sr-only">{label}</span>
        <input
          key={value}
          name="q"
          type="search"
          defaultValue={value}
          maxLength={100}
          placeholder={label}
          onBlur={(e) => e.target.value.trim() !== value && e.target.form?.requestSubmit()}
          className="min-h-12 w-full min-w-0 bg-transparent outline-none placeholder:text-muted"
        />
      </label>
    </form>
  )
}
