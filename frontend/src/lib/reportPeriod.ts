import { addMonths, formatDate, formatPeriod, lastDayOf } from './dates'

export type PeriodMode = 'bulan' | 'tahun' | 'bebas'
export type ReportPeriod = { mode: PeriodMode; month: string; year: string; from: string; to: string }

const isDate = (value: string | null): value is string => value !== null && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))

/** Membaca periode laporan dari alamat halaman. Nilai yang tidak dikenal diganti bawaannya. */
export function readPeriod(params: URLSearchParams, today: string): ReportPeriod {
  const mode = (['bulan', 'tahun', 'bebas'] as const).find((m) => m === params.get('periode')) ?? 'tahun'
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.get('bulan') ?? '') ? params.get('bulan')! : today.slice(0, 7)
  const year = /^20\d{2}$/.test(params.get('tahun') ?? '') ? params.get('tahun')! : today.slice(0, 4)
  if (mode === 'bulan') return { mode, month, year, from: `${month}-01`, to: lastDayOf(month) }
  if (mode === 'tahun') return { mode, month, year, from: `${year}-01-01`, to: `${year}-12-31` }
  const from = params.get('dari')
  const to = params.get('sampai')
  return { mode, month, year, from: isDate(from) ? from : `${addMonths(`${today.slice(0, 7)}-01`, -2)}`, to: isDate(to) ? to : today }
}

export function describePeriod({ mode, month, year, from, to }: ReportPeriod) {
  if (mode === 'bulan') return formatPeriod(month)
  if (mode === 'tahun') return `Tahun ${year}`
  return `${formatDate(from)} sampai ${formatDate(to)}`
}
