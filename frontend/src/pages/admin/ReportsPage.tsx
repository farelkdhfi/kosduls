import { useSearchParams } from 'react-router'
import { AdminState, Card } from '../../components/AdminState'
import { SelectField } from '../../components/form'
import { MoneyChart, MoneyTable } from '../../components/MoneyChart'
import { PageTitle } from '../../components/PageTitle'
import { byName, useProperties } from '../../lib/admin'
import { addMonths, formatPeriod, today } from '../../lib/dates'
import { exportUrl, useReport } from '../../lib/reports'

export function ReportsPage() {
  const [params, setParams] = useSearchParams()
  const properties = useProperties()
  const current = today().slice(0, 7)
  const months = Array.from({ length: 24 }, (_, i) => addMonths(`${current}-01`, -i).slice(0, 7))
  const pick = (key: string, fallback: string) => months.find((m) => m === params.get(key)) ?? fallback
  const to = pick('sampai', current)
  const chosenFrom = pick('dari', months[5])
  const filter = { from: chosenFrom > to ? to : chosenFrom, to, propertyId: /^\d+$/.test(params.get('properti') ?? '') ? params.get('properti')! : '' }
  const { data, error, isPlaceholderData, refetch } = useReport(filter)
  if (!data) return <AdminState title="Laporan" error={error} onRetry={() => void refetch()} />

  const change = (key: string, value: string) => {
    const next = new URLSearchParams({ dari: filter.from, sampai: filter.to, ...(filter.propertyId && { properti: filter.propertyId }) })
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { preventScrollReset: true })
  }
  const options = months.map((m) => (
    <option key={m} value={m}>
      {formatPeriod(m)}
    </option>
  ))

  return (
    <div className="max-w-5xl">
      <PageTitle title="Laporan">Pemasukan dihitung di bulan uangnya diterima. Bukti yang belum kamu terima belum ikut dihitung.</PageTitle>
      <div className="mt-8 grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.4fr_auto]">
        <SelectField label="Dari" value={filter.from} onChange={(e) => change('dari', e.target.value)}>
          {options}
        </SelectField>
        <SelectField label="Sampai" value={filter.to} onChange={(e) => change('sampai', e.target.value)}>
          {options}
        </SelectField>
        <SelectField label="Properti" value={filter.propertyId} onChange={(e) => change('properti', e.target.value)}>
          <option value="">Semua, termasuk pengeluaran umum</option>
          {[...(properties.data ?? [])].sort(byName).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </SelectField>
        <a
          href={exportUrl(filter)}
          className="flex min-h-12 items-center justify-center rounded-control bg-ink px-5 text-sm font-semibold text-white transition-colors hover:bg-ink/85"
        >
          Unduh Excel
        </a>
      </div>
      <div className={`mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 transition-opacity ${isPlaceholderData ? 'opacity-50' : ''}`}>
        <Card>
          <MoneyChart months={data} />
        </Card>
        <Card>
          <MoneyTable months={data} />
        </Card>
      </div>
    </div>
  )
}
