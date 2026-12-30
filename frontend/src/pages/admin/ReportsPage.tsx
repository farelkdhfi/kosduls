import { useSearchParams } from 'react-router'
import { Card } from '../../components/AdminState'
import { ChoiceGroup } from '../../components/ChoiceGroup'
import { SelectField, TextField } from '../../components/form'
import { MoneyChart } from '../../components/MoneyChart'
import { PageTitle } from '../../components/PageTitle'
import { MonthlyTable, SplitRecap, UnitTable } from '../../components/ReportTables'
import { byName, useProperties } from '../../lib/admin'
import { formatRupiah } from '../../lib/catalog'
import { addMonths, formatPeriod, periodsBetween, today } from '../../lib/dates'
import { describePeriod, readPeriod, type ReportPeriod } from '../../lib/reportPeriod'
import { addFigures, exportUrl, monthTotal, toMonthTotals, useReport, type Report } from '../../lib/reports'

const modes = [
  { value: 'bulan', label: 'Per bulan' },
  { value: 'tahun', label: 'Per tahun' },
  { value: 'bebas', label: 'Atur periode' },
]
const types = [
  { value: '', label: 'Kos dan kontrakan' },
  { value: 'kos', label: 'Kos saja' },
  { value: 'kontrakan', label: 'Kontrakan saja' },
]
const layouts = [
  { value: 'pisah', label: 'Dipisah per kolom' },
  { value: 'gabung', label: 'Digabung' },
]
const button = 'flex min-h-12 items-center justify-center rounded-control px-5 text-sm font-semibold transition-colors'

export function ReportsPage() {
  const [params, setParams] = useSearchParams()
  const properties = useProperties()
  const period = readPeriod(params, today())
  const type = types.find((t) => t.value === params.get('jenis'))?.value ?? ''
  const propertyId = /^\d+$/.test(params.get('properti') ?? '') ? params.get('properti')! : ''
  // Memisahkan kos dan kontrakan hanya berguna kalau keduanya ikut dalam laporan.
  const canSplit = !type && !propertyId
  const split = canSplit && params.get('tampilan') !== 'gabung'
  const filter = { from: period.from, to: period.to, type, propertyId }
  const wrongOrder = period.from > period.to
  const { data, error, isPlaceholderData, refetch } = useReport(filter, !wrongOrder)

  const change = (next: Record<string, string>) => {
    const all = { ...Object.fromEntries(params), ...next }
    setParams(Object.entries(all).filter(([, v]) => v), { preventScrollReset: true })
  }
  const choices = [...(properties.data ?? [])].filter((p) => !type || p.type === type).sort(byName)
  const scope = choices.find((p) => String(p.id) === propertyId)?.name ?? types.find((t) => t.value === type)!.label

  return (
    <div className="max-w-6xl">
      <PageTitle title="Laporan">
        {describePeriod(period)}. {scope}.
      </PageTitle>

      <section aria-label="Pilihan laporan" className="mt-8 grid gap-6 rounded-card bg-white p-6 md:p-8 print:hidden">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="grid content-start gap-4">
            <ChoiceGroup legend="Periode" name="periode" value={period.mode} options={modes} onChange={(periode) => change({ periode })} />
            <PeriodFields period={period} change={change} wrongOrder={wrongOrder} />
          </div>
          <div className="grid content-start gap-4">
            <ChoiceGroup legend="Yang dilaporkan" name="jenis" value={type} options={types} onChange={(jenis) => change({ jenis, properti: '' })} />
            <SelectField label="Properti" value={propertyId} onChange={(e) => change({ properti: e.target.value })}>
              <option value="">Semua properti</option>
              {choices.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </SelectField>
          </div>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-6">
          {canSplit ? (
            <ChoiceGroup legend="Kos dan kontrakan" name="tampilan" value={split ? 'pisah' : 'gabung'} options={layouts} onChange={(tampilan) => change({ tampilan })} />
          ) : (
            <p className="text-sm text-muted">Pengeluaran umum tidak ikut dihitung di pilihan ini.</p>
          )}
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => window.print()} className={`${button} bg-surface hover:bg-line`}>
              Cetak atau simpan PDF
            </button>
            {!wrongOrder && (
              <a href={exportUrl(filter, split)} className={`${button} bg-ink text-white hover:bg-ink/85`}>
                Unduh Excel
              </a>
            )}
          </div>
        </div>
      </section>

      <div className={`mt-6 transition-opacity ${isPlaceholderData ? 'opacity-50' : ''}`}>
        {data && !error ? <ReportBody report={data} split={split} /> : !wrongOrder && <ReportState error={error} onRetry={() => void refetch()} />}
      </div>
    </div>
  )
}

function ReportState({ error, onRetry }: { error: Error | null; onRetry: () => void }) {
  return (
    <Card>
      {error ? (
        <>
          <p role="alert" className="mb-5 font-medium">
            {error.message}
          </p>
          <button type="button" onClick={onRetry} className={`${button} bg-ink text-white`}>
            Coba lagi
          </button>
        </>
      ) : (
        <p role="status" className="text-muted">
          Memuat...
        </p>
      )}
    </Card>
  )
}

type PeriodProps = { period: ReportPeriod; change: (next: Record<string, string>) => void; wrongOrder: boolean }

function PeriodFields({ period, change, wrongOrder }: PeriodProps) {
  const now = today()
  if (period.mode === 'bulan') {
    const months = periodsBetween(addMonths(`${now.slice(0, 7)}-01`, -35).slice(0, 7), addMonths(`${now.slice(0, 7)}-01`, 1).slice(0, 7)).reverse()
    return (
      <SelectField label="Bulan" value={period.month} onChange={(e) => change({ bulan: e.target.value })}>
        {(months.includes(period.month) ? months : [period.month, ...months]).map((m) => (
          <option key={m} value={m}>
            {formatPeriod(m)}
          </option>
        ))}
      </SelectField>
    )
  }
  if (period.mode === 'tahun') {
    const current = Number(now.slice(0, 4))
    const years = Array.from({ length: 7 }, (_, i) => String(current + 1 - i))
    return (
      <SelectField label="Tahun" value={period.year} onChange={(e) => change({ tahun: e.target.value })}>
        {(years.includes(period.year) ? years : [period.year, ...years]).map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </SelectField>
    )
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField label="Dari tanggal" type="date" value={period.from} onChange={(e) => e.target.value && change({ dari: e.target.value, sampai: period.to })} />
      <TextField
        label="Sampai tanggal"
        type="date"
        value={period.to}
        onChange={(e) => e.target.value && change({ dari: period.from, sampai: e.target.value })}
        error={wrongOrder ? 'Tidak boleh sebelum tanggal awal.' : undefined}
      />
    </div>
  )
}

function ReportBody({ report, split }: { report: Report; split: boolean }) {
  const total = addFigures(...report.months.map(monthTotal))
  const facts = [
    { label: 'Kas masuk', value: total.income },
    { label: 'Pengeluaran', value: total.expenses },
    { label: 'Laba bersih', value: total.income - total.expenses },
    { label: 'Sisa tagihan', value: total.remaining },
  ]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-6 rounded-card bg-ink p-6 text-white md:p-8 lg:grid-cols-4 print:border print:border-line print:bg-white print:text-ink">
        {facts.map((f) => (
          <div key={f.label}>
            <dt className="text-sm text-white/75 print:text-muted">{f.label}</dt>
            <dd className="mt-1 text-xl font-semibold tracking-tight md:text-2xl">{formatRupiah(f.value)}</dd>
          </div>
        ))}
      </dl>
      {report.months.length > 1 && (
        <Card>
          <h2 className="mb-5 text-xl font-semibold">Uang masuk dan keluar</h2>
          <MoneyChart months={toMonthTotals(report.months)} />
        </Card>
      )}
      <Card>
        <h2 className="mb-3 text-xl font-semibold">Per bulan</h2>
        <MonthlyTable months={report.months} split={split} />
      </Card>
      {split && (
        <div className="break-inside-avoid">
          <Card>
            <h2 className="mb-3 text-xl font-semibold">Rekap kontrakan dan kos</h2>
            <SplitRecap months={report.months} />
          </Card>
        </div>
      )}
      {report.units.length > 0 && (
        <Card>
          <h2 className="mb-3 text-xl font-semibold">Per unit</h2>
          <UnitTable units={report.units} />
        </Card>
      )}
      <p className="max-w-[75ch] text-sm leading-relaxed text-muted">
        Kas masuk dan pengeluaran dihitung di tanggal uangnya diterima atau dikeluarkan. Total tagihan dan sisanya dihitung dari tagihan yang jatuh tempo di periode ini, sesuai pembayaran sampai hari ini.
      </p>
    </div>
  )
}
