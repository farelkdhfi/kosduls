import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'

/** Hasilnya menyusul sendiri sebentar setelah berhenti mengetik. Enter langsung mencari. */
export function SearchBox({ label, value, onSearch }: { label: string; value: string; onSearch: (text: string) => void }) {
  const [text, setText] = useState(value)
  const [known, setKnown] = useState(value)
  if (value !== known) {
    setKnown(value)
    if (value !== text.trim()) setText(value) // Berubah dari luar, misalnya tombol kembali.
  }

  useEffect(() => {
    if (text.trim() === value) return
    const timer = setTimeout(() => onSearch(text.trim()), 400)
    return () => clearTimeout(timer)
  }, [text, value, onSearch])

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault()
        onSearch(text.trim())
      }}
    >
      <label className="flex items-center gap-3 rounded-control border border-line bg-white px-4 focus-within:border-ink">
        <Search className="size-5 shrink-0 text-muted" aria-hidden="true" />
        <span className="sr-only">{label}</span>
        <input type="search" value={text} onChange={(e) => setText(e.target.value)} maxLength={100} placeholder={label} className="min-h-12 w-full min-w-0 bg-transparent outline-none placeholder:text-muted" />
      </label>
    </form>
  )
}
