import { dueDayFrom, lastDayOf } from './dates'

type Terms = { start: string; billingStart: string; dueDay: number; rent: number }

/** Tagihan pertama sebuah sewa. Hitungannya sama dengan pembuat tagihan di backend. */
export function firstInvoice({ start, billingStart, dueDay, rent }: Terms) {
  const month = billingStart || start.slice(0, 7)
  const last = lastDayOf(month)
  const wanted = `${month}-${String(dueDay).padStart(2, '0')}`
  const inMonth = wanted > last ? last : wanted
  const due = inMonth < start ? start : inMonth
  const days = Number(last.slice(8))
  const day = dueDayFrom(start)
  // Bulan masuk dihitung per hari kalau jatuh temponya bukan di tanggal masuk.
  const partial = month === start.slice(0, 7) && dueDay !== day && day > 1
  const amount = partial ? Math.max(1000, Math.round((rent * (days - day + 1)) / days / 1000) * 1000) : rent
  return { month, due, amount, partial }
}
