// Tanggal dari API berbentuk YYYY-MM-DD tanpa jam. Zona waktu dipaksa di kedua
// arah, supaya tanggalnya tidak bergeser sehari di perangkat yang salah atur.

/** Tanggal hari ini di WIB, bentuk YYYY-MM-DD. */
export const today = (now = new Date()) => now.toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' })

export function addMonths(date: string, months: number) {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() + months)
  return d.toISOString().slice(0, 10)
}

const long = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'UTC' })
export const formatDate = (date: string) => long.format(new Date(`${date}T00:00:00Z`))

const moment = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })
export const formatMoment = (iso: string) => moment.format(new Date(iso))

/** Jatuh tempo mengikuti tanggal masuk. */
export const dueDayFrom = (date: string) => Number(date.slice(8, 10)) || 1

/** "2027-01" menjadi "Januari 2027". */
const monthYear = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' })
export const formatPeriod = (period: string) => monthYear.format(new Date(`${period}-01T00:00:00Z`))

/** Bulan depan, bulan ini, dan 11 bulan ke belakang, bentuk YYYY-MM. */
export const recentPeriods = (from = today()) => Array.from({ length: 13 }, (_, i) => addMonths(`${from.slice(0, 7)}-01`, 1 - i).slice(0, 7))

/** Hari terakhir sebuah bulan: "2027-02" menjadi "2027-02-28". */
export function lastDayOf(period: string) {
  const [year, month] = period.split('-').map(Number)
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)
}

/** Daftar bulan berurutan, keduanya termasuk. */
export function periodsBetween(first: string, last: string) {
  const out: string[] = []
  for (let p = first; p <= last; p = addMonths(`${p}-01`, 1).slice(0, 7)) out.push(p)
  return out
}

/** Selisih hari dari hari ini. Negatif berarti sudah lewat. */
export const daysUntil = (date: string, from = today()) => Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)

/** Jatuh tempo dalam bahasa sehari-hari. Yang masih jauh ditulis tanggalnya. */
export function dueText(date: string, from = today()) {
  const days = daysUntil(date, from)
  if (days < 0) return `Telat ${-days} hari`
  if (days === 0) return 'Jatuh tempo hari ini'
  if (days === 1) return 'Jatuh tempo besok'
  return days <= 7 ? `Jatuh tempo ${days} hari lagi` : `Jatuh tempo ${formatDate(date)}`
}
