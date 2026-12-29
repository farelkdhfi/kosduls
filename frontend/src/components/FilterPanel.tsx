import { useFacilities } from '../lib/catalog'
import { policyOptions, typeOptions, type Filters } from '../lib/filters'
import { ChoiceGroup } from './ChoiceGroup'

type Props = { filters: Filters; onChange: (change: Partial<Filters>) => void }

const checkbox = 'size-5 shrink-0 cursor-pointer accent-ink'

export function FilterPanel({ filters, onChange }: Props) {
  const facilities = useFacilities()

  return (
    <div className="grid gap-8">
      <ChoiceGroup legend="Tipe" name="tipe" value={filters.tipe} options={typeOptions} onChange={(tipe) => onChange({ tipe })} />
      <label className="flex cursor-pointer items-center gap-3 font-semibold">
        <input type="checkbox" className={checkbox} checked={filters.tersedia} onChange={(e) => onChange({ tersedia: e.target.checked })} />
        Hanya yang kosong
      </label>
      <fieldset>
        <legend className="mb-3 font-semibold">Harga per bulan</legend>
        <div className="grid grid-cols-2 gap-3">
          <PriceInput label="Terendah" value={filters.min} onCommit={(min) => onChange({ min })} />
          <PriceInput label="Tertinggi" value={filters.maks} onCommit={(maks) => onChange({ maks })} />
        </div>
      </fieldset>
      <ChoiceGroup legend="Penghuni" name="penghuni" value={filters.penghuni} options={policyOptions} onChange={(penghuni) => onChange({ penghuni })} />
      {facilities.data && (
        <fieldset>
          <legend className="mb-3 font-semibold">Fasilitas</legend>
          <div className="grid gap-1">
            {facilities.data.map(({ slug, name }) => (
              <label key={slug} className="flex min-h-9 cursor-pointer items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  className={checkbox}
                  checked={filters.fasilitas.includes(slug)}
                  onChange={(e) => onChange({ fasilitas: e.target.checked ? [...filters.fasilitas, slug] : filters.fasilitas.filter((s) => s !== slug) })}
                />
                {name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  )
}

const grouped = (digits: string) => (digits ? Number(digits).toLocaleString('id-ID') : '')

/** Pencarian baru jalan setelah selesai mengetik (Enter atau pindah kolom), bukan di setiap angka. */
function PriceInput({ label, value, onCommit }: { label: string; value: string; onCommit: (value: string) => void }) {
  const commit = (input: HTMLInputElement) => {
    const digits = input.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 9)
    input.value = grouped(digits)
    if (digits !== value) onCommit(digits)
  }
  return (
    <label className="text-sm text-muted">
      {label}
      <span className="mt-1 flex items-center rounded-control border border-line bg-white px-3 text-ink focus-within:border-ink">
        Rp
        <input
          key={value}
          defaultValue={grouped(value)}
          inputMode="numeric"
          autoComplete="off"
          className="min-h-11 w-full min-w-0 bg-transparent pl-1 outline-none"
          onBlur={(e) => commit(e.currentTarget)}
          onKeyDown={(e) => e.key === 'Enter' && commit(e.currentTarget)}
        />
      </span>
    </label>
  )
}
