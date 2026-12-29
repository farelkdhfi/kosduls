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

/** Jatuh tempo mengikuti tanggal masuk, paling akhir tanggal 28 supaya ada di semua bulan. */
export const dueDayFrom = (date: string) => Math.min(Number(date.slice(8, 10)) || 1, 28)

/** "2027-01" menjadi "Januari 2027". */
const monthYear = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' })
export const formatPeriod = (period: string) => monthYear.format(new Date(`${period}-01T00:00:00Z`))

/** Bulan depan, bulan ini, dan 11 bulan ke belakang, bentuk YYYY-MM. */
export const recentPeriods = (from = today()) => Array.from({ length: 13 }, (_, i) => addMonths(`${from.slice(0, 7)}-01`, 1 - i).slice(0, 7))
