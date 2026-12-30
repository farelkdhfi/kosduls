import { useState } from 'react'
import { dueDayFrom, today } from './dates'
import { readNumber } from './numbers'
import type { AvailableUnit, LeaseInput, Settings } from './tenancy'

export const laterOf = (a: string, b: string) => (a > b ? a : b)

/** Isian sewa yang dipakai di halaman penyewa baru dan penyewa lama. */
export function useLeaseDraft(units: AvailableUnit[], settings: Settings, initialUnit?: number) {
  const [unit, setUnit] = useState(units.find((u) => u.id === initialUnit))
  const [rent, setRent] = useState(unit?.monthly_price ?? 0)
  const [date, setDate] = useState(today())
  const [dueDay, setDueDay] = useState(settings.default_due_day ?? dueDayFrom(date))
  const [free, setFree] = useState(false)
  const thisMonth = today().slice(0, 7)
  const [chosenStart, setBillingStart] = useState(thisMonth)
  const firstMonth = date.slice(0, 7)
  // Sewa yang mulainya bulan depan selalu ditagih sejak bulan masuknya.
  const canChooseStart = !free && firstMonth !== '' && firstMonth <= thisMonth
  const billingStart = !canChooseStart ? '' : laterOf(chosenStart, firstMonth)

  return {
    unit, rent, date, dueDay, free, thisMonth, firstMonth, canChooseStart, billingStart,
    setRent, setDueDay, setFree, setBillingStart,
    pickUnit(id: number) {
      const next = units.find((u) => u.id === id)
      setUnit(next)
      setRent(next?.monthly_price ?? 0)
    },
    pickDate(next: string) {
      setDate(next)
      if (settings.default_due_day === null) setDueDay(dueDayFrom(next))
    },
    toInput: (form: FormData, tenantId: number): LeaseInput => ({
      tenant_id: tenantId,
      unit_id: unit?.id ?? 0,
      start_date: date,
      billing_start: billingStart,
      monthly_rent: free ? 0 : rent,
      deposit: readNumber(form.get('deposit')) ?? 0,
      due_day: dueDay,
    }),
  }
}
