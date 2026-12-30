import type { ReactNode } from 'react'
import { formatRupiah, typeLabel } from '../lib/catalog'
import { formatPeriod } from '../lib/dates'
import { addFigures, monthTotal, type Figures, type ReportMonth, type UnitReport } from '../lib/reports'

const cell = 'py-3 pl-5 text-right whitespace-nowrap tabular-nums'

/** Tabel angka yang bisa digeser ke samping di layar kecil. */
function ScrollTable({ label, columns, children }: { label: string; columns: string[]; children: ReactNode }) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className="overflow-x-auto print:overflow-visible">
      <table className="w-full text-sm">
        <thead className="text-muted">
          <tr className="border-b border-line">
            {columns.map((name, i) => (
              <th key={name} className={`${i === 0 ? 'py-3 text-left' : cell} align-bottom font-medium`}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        {children}
      </table>
    </div>
  )
}

function Row({ label, values, strong = false }: { label: ReactNode; values: number[]; strong?: boolean }) {
  return (
    <tr className={`break-inside-avoid ${strong ? 'font-semibold' : 'border-b border-line'}`}>
      <th scope="row" className="py-3 text-left font-medium whitespace-nowrap">
        {label}
      </th>
      {values.map((value, i) => (
        <td key={i} className={`${cell} ${value < 0 ? 'text-danger' : ''}`}>
          {formatRupiah(value)}
        </td>
      ))}
    </tr>
  )
}

const totalMonth = (months: ReportMonth[]): ReportMonth => ({
  month: '',
  kos: addFigures(...months.map((m) => m.kos)),
  kontrakan: addFigures(...months.map((m) => m.kontrakan)),
  umum: addFigures(...months.map((m) => m.umum)),
})

export function MonthlyTable({ months, split }: { months: ReportMonth[]; split: boolean }) {
  const columns = split
    ? ['Bulan', 'Kas masuk kontrakan', 'Kas masuk kos', 'Total kas masuk', 'Sisa tagihan', 'Total pengeluaran', 'Surplus/defisit']
    : ['Bulan', 'Total tagihan', 'Kas masuk', 'Sisa tagihan', 'Pengeluaran', 'Surplus/defisit']
  const values = (m: ReportMonth) => {
    const t = monthTotal(m)
    return split ? [m.kontrakan.income, m.kos.income, t.income, t.remaining, t.expenses, t.income - t.expenses] : [t.billed, t.income, t.remaining, t.expenses, t.income - t.expenses]
  }
  return (
    <ScrollTable label="Laporan per bulan" columns={columns}>
      <tbody>
        {months.map((m) => (
          <Row key={m.month} label={formatPeriod(m.month)} values={values(m)} />
        ))}
      </tbody>
      <tfoot className="print:table-row-group">
        <Row label="Total" values={values(totalMonth(months))} strong />
      </tfoot>
    </ScrollTable>
  )
}

const lines: { label: string; pick: (f: Figures) => number }[] = [
  { label: 'Total tagihan', pick: (f) => f.billed },
  { label: 'Total kas masuk', pick: (f) => f.income },
  { label: 'Total sisa tagihan', pick: (f) => f.remaining },
  { label: 'Total pengeluaran', pick: (f) => f.expenses },
  { label: 'Laba bersih', pick: (f) => f.income - f.expenses },
]

/** Rekap satu periode dengan kontrakan dan kos bersebelahan. */
export function SplitRecap({ months }: { months: ReportMonth[] }) {
  const t = totalMonth(months)
  return (
    <ScrollTable label="Rekap kontrakan dan kos" columns={['Keterangan', 'Kontrakan', 'Kos', 'Umum', 'Total gabungan']}>
      <tbody>
        {lines.map(({ label, pick }, i) => (
          <Row key={label} label={label} values={[t.kontrakan, t.kos, t.umum, monthTotal(t)].map(pick)} strong={i === lines.length - 1} />
        ))}
      </tbody>
    </ScrollTable>
  )
}

export function UnitTable({ units }: { units: UnitReport[] }) {
  const sum = (key: 'billed' | 'income' | 'remaining') => units.reduce((total, u) => total + u[key], 0)
  return (
    <ScrollTable label="Laporan per unit" columns={['Unit', 'Total tagihan', 'Kas masuk', 'Sisa tagihan']}>
      <tbody>
        {units.map((u) => (
          <Row
            key={u.id}
            label={
              <>
                {u.name}
                <span className="block text-xs font-normal text-muted">
                  {u.property_name}, {u.category || typeLabel[u.property_type].toLowerCase()}
                </span>
              </>
            }
            values={[u.billed, u.income, u.remaining]}
          />
        ))}
      </tbody>
      <tfoot className="print:table-row-group">
        <Row label="Total" values={[sum('billed'), sum('income'), sum('remaining')]} strong />
      </tfoot>
    </ScrollTable>
  )
}
