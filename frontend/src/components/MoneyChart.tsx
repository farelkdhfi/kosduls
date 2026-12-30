import { useState } from 'react'
import { formatRupiah, formatShortPrice } from '../lib/catalog'
import { formatPeriod } from '../lib/dates'
import { axisTop, type MonthTotal } from '../lib/reports'

const series = [
  { key: 'income', label: 'Pemasukan', fill: 'bg-chart-income' },
  { key: 'expenses', label: 'Pengeluaran', fill: 'bg-chart-expense' },
] as const

const shortMonth = new Intl.DateTimeFormat('id-ID', { month: 'short', timeZone: 'UTC' })

/** Pemasukan dan pengeluaran per bulan. Angka lengkapnya selalu ada di tabel. */
export function MoneyChart({ months }: { months: MonthTotal[] }) {
  const [active, setActive] = useState<number | null>(null)
  const top = axisTop(Math.max(...months.flatMap((m) => [m.income, m.expenses])))
  const ticks = [4, 3, 2, 1, 0].map((n) => (top / 4) * n)
  const crowded = months.length > 12

  return (
    <figure className="break-inside-avoid [print-color-adjust:exact]">
      <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {series.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <span className={`size-3 rounded-sm ${s.fill}`} aria-hidden="true" />
            {s.label}
          </li>
        ))}
      </ul>
      {/* Grafik untuk mata. Pembaca layar memakai tabel di bawahnya. */}
      <div className="mt-6 flex gap-3" aria-hidden="true">
        <div className="flex h-56 flex-col justify-between text-right text-xs text-muted">
          {ticks.map((t) => (
            <span key={t} className="-my-2 leading-4 whitespace-nowrap">
              {t === 0 ? '0' : formatShortPrice(t)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="absolute inset-x-0 top-0 flex h-56 flex-col justify-between">
            {ticks.map((t) => (
              <div key={t} className={`border-t ${t === 0 ? 'border-ink' : 'border-line'}`} />
            ))}
          </div>
          <div className="relative flex">
            {months.map((m, i) => (
              <div key={m.month} className="relative min-w-0 flex-1" onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)}>
                <div className={`flex h-56 items-end justify-center gap-0.5 rounded-t-lg px-0.5 transition-colors ${active === i ? 'bg-ink/5' : ''}`}>
                  {series.map((s) => (
                    <div key={s.key} className={`w-full max-w-6 rounded-t-sm ${s.fill}`} style={{ height: `${(m[s.key] / top) * 100}%` }} />
                  ))}
                </div>
                <p className={`mt-2 text-center whitespace-nowrap max-sm:-mx-3 text-xs text-muted ${crowded && i % 3 !== 0 ? 'invisible' : months.length > 6 && i % 2 !== 0 ? 'max-sm:invisible' : ''}`}>
                  {shortMonth.format(new Date(`${m.month}-01T00:00:00Z`))}
                </p>
                {active === i && <Tooltip month={m} side={i < months.length / 2 ? 'left' : 'right'} />}
              </div>
            ))}
          </div>
        </div>
      </div>
    </figure>
  )
}

function Tooltip({ month: m, side }: { month: MonthTotal; side: 'left' | 'right' }) {
  return (
    <div className={`pointer-events-none absolute top-2 z-10 w-56 rounded-control border border-line bg-white p-3 text-sm ${side === 'left' ? 'left-1/2' : 'right-1/2'}`}>
      <p className="font-semibold">{formatPeriod(m.month)}</p>
      {series.map((s) => (
        <p key={s.key} className="mt-1 flex items-center gap-2">
          <span className={`size-2.5 rounded-sm ${s.fill}`} />
          <span className="text-muted">{s.label}</span>
          <span className="ml-auto font-medium">{formatRupiah(m[s.key])}</span>
        </p>
      ))}
    </div>
  )
}

export function MoneyTable({ months }: { months: MonthTotal[] }) {
  const sum = (key: 'income' | 'expenses') => months.reduce((total, m) => total + m[key], 0)
  const cell = 'py-3 pl-4 text-right whitespace-nowrap tabular-nums'
  return (
    <div role="region" aria-label="Tabel uang masuk dan keluar" tabIndex={0} className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-muted">
          <tr className="border-b border-line">
            <th className="py-3 text-left font-medium">Bulan</th>
            <th className={`${cell} font-medium`}>Pemasukan</th>
            <th className={`${cell} font-medium`}>Pengeluaran</th>
            <th className={`${cell} font-medium`}>Selisih</th>
          </tr>
        </thead>
        <tbody>
          {months.map((m) => (
            <tr key={m.month} className="border-b border-line">
              <th scope="row" className="py-3 text-left font-medium whitespace-nowrap">
                {formatPeriod(m.month)}
              </th>
              <td className={cell}>{formatRupiah(m.income)}</td>
              <td className={cell}>{formatRupiah(m.expenses)}</td>
              <td className={cell}>{formatRupiah(m.income - m.expenses)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="font-semibold">
          <tr>
            <th scope="row" className="py-3 text-left">
              Total
            </th>
            <td className={cell}>{formatRupiah(sum('income'))}</td>
            <td className={cell}>{formatRupiah(sum('expenses'))}</td>
            <td className={cell}>{formatRupiah(sum('income') - sum('expenses'))}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
