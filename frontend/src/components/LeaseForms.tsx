import { useRef, useState } from 'react'
import { fieldErrors } from '../lib/api'
import { formatRupiah } from '../lib/catalog'
import { addMonths, dueDayFrom, formatDate, formatPeriod, periodsBetween, today } from '../lib/dates'
import { readNumber } from '../lib/numbers'
import { useAvailableUnits, useEndLease, useSaveLease, useSettings, useStartLease, type AvailableUnit, type Lease, type Settings } from '../lib/tenancy'
import { AddInvoiceDialog } from './BillingDialogs'
import { CheckField, FormError, MoneyField, SavedNote, SelectField, SubmitButton, TextField } from './form'

const days = Array.from({ length: 31 }, (_, i) => i + 1)

export function StartLease({ tenantId, unitId }: { tenantId: number; unitId?: number }) {
  const units = useAvailableUnits()
  const settings = useSettings()
  const failed = units.error ?? settings.error
  if (failed) return <FormError error={failed} />
  if (!units.data || !settings.data) return <p className="text-muted">Memuat...</p>
  if (units.data.length === 0) return <p className="text-muted">Semua hunian sedang terisi atau diperbaiki.</p>
  return <StartLeaseForm tenantId={tenantId} units={units.data} settings={settings.data} initialUnit={unitId} />
}

type StartProps = { tenantId: number; units: AvailableUnit[]; settings: Settings; initialUnit?: number }

function StartLeaseForm({ tenantId, units, settings, initialUnit }: StartProps) {
  const start = useStartLease()
  const [unit, setUnit] = useState(units.find((u) => u.id === initialUnit))
  const [date, setDate] = useState(today())
  const [dueDay, setDueDay] = useState(settings.default_due_day ?? dueDayFrom(date))
  const [free, setFree] = useState(false)
  const thisMonth = today().slice(0, 7)
  const [chosenStart, setBillingStart] = useState(thisMonth)
  const firstMonth = date.slice(0, 7)
  // Sewa lama yang baru dicatat perlu tahu sejak bulan apa mulai ditagih.
  const older = firstMonth !== '' && firstMonth < thisMonth
  const billingStart = !older ? '' : chosenStart < firstMonth ? firstMonth : chosenStart
  const errors = fieldErrors(start.error)
  const properties = [...new Set(units.map((u) => u.property_name))]

  return (
    <form
      noValidate
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        start.mutate({
          tenant_id: tenantId,
          unit_id: unit?.id ?? 0,
          start_date: date,
          billing_start: free ? '' : billingStart,
          monthly_rent: free ? 0 : (readNumber(form.get('monthly_rent')) ?? 0),
          deposit: readNumber(form.get('deposit')) ?? 0,
          due_day: dueDay,
        })
      }}
    >
      <SelectField label="Hunian" value={unit?.id ?? ''} onChange={(e) => setUnit(units.find((u) => u.id === Number(e.target.value)))} error={errors.unit_id}>
        <option value="">Pilih yang masih kosong</option>
        {properties.map((name) => (
          <optgroup key={name} label={name}>
            {units
              .filter((u) => u.property_name === name)
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}, {formatRupiah(u.monthly_price)}
                </option>
              ))}
          </optgroup>
        ))}
      </SelectField>
      <div className="grid gap-6 sm:grid-cols-2">
        <TextField
          label="Tanggal masuk"
          type="date"
          value={date}
          max={addMonths(today(), 3)}
          onChange={(e) => {
            setDate(e.target.value)
            if (settings.default_due_day === null) setDueDay(dueDayFrom(e.target.value))
          }}
          error={errors.start_date}
        />
        {!free && <DueDay value={dueDay} onChange={setDueDay} error={errors.due_day} />}
        {/* key membuat harga ikut berganti saat hunian lain dipilih. */}
        {!free && <MoneyField key={unit?.id} label="Sewa per bulan (Rp)" name="monthly_rent" defaultValue={unit?.monthly_price} error={errors.monthly_rent} />}
        <MoneyField label="Deposit (Rp)" name="deposit" defaultValue={settings.default_deposit} hint="Isi 0 kalau tanpa deposit." error={errors.deposit} />
      </div>
      {older && !free && (
        <SelectField
          label="Mulai ditagih bulan"
          value={billingStart}
          onChange={(e) => setBillingStart(e.target.value)}
          hint="Pilih bulan lalu kalau masih ada yang belum dibayar, atau bulan depan kalau sudah lunas di muka."
          error={errors.billing_start}
        >
          {periodsBetween(max(firstMonth, shift(thisMonth, -24)), shift(thisMonth, 12)).map((p) => (
            <option key={p} value={p}>
              {formatPeriod(p)}
            </option>
          ))}
        </SelectField>
      )}
      <CheckField label="Gratis, tidak ditagih" checked={free} onChange={(e) => setFree(e.target.checked)} hint="Untuk keluarga atau penjaga. Bisa diubah kapan saja." />
      {!free && !older && dueDay !== dueDayFrom(date) && !date.endsWith('-01') && (
        <p className="rounded-control bg-surface px-4 py-3 text-sm leading-relaxed">
          Karena jatuh temponya berbeda dari tanggal masuk, tagihan pertama dihitung per hari sampai akhir bulan. Bulan berikutnya penuh.
        </p>
      )}
      <FormError error={start.error} />
      <SubmitButton pending={start.isPending}>Mulai sewa</SubmitButton>
    </form>
  )
}

const shift = (period: string, months: number) => addMonths(`${period}-01`, months).slice(0, 7)
const max = (a: string, b: string) => (a > b ? a : b)

function DueDay({ value, onChange, error }: { value: number; onChange: (day: number) => void; error?: string }) {
  return (
    <SelectField
      label="Jatuh tempo tiap bulan"
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      hint={value > 28 ? 'Di bulan yang lebih pendek, dipakai hari terakhirnya.' : undefined}
      error={error}
    >
      {days.map((day) => (
        <option key={day} value={day}>
          Tanggal {day}
        </option>
      ))}
    </SelectField>
  )
}

export function ActiveLease({ lease }: { lease: Lease }) {
  const save = useSaveLease(lease.id)
  const [dueDay, setDueDay] = useState(lease.due_day)
  const [free, setFree] = useState(lease.monthly_rent === 0)
  const errors = fieldErrors(save.error)

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">
            {lease.unit_name}, {lease.property_name}
          </h2>
          <p className="mt-1 text-muted">Sejak {formatDate(lease.start_date)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <AddInvoiceDialog leaseId={lease.id} />
          <EndLease lease={lease} />
        </div>
      </div>
      <form
        noValidate
        className="mt-6 grid gap-6"
        onSubmit={(e) => {
          e.preventDefault()
          const form = new FormData(e.currentTarget)
          save.mutate({ monthly_rent: free ? 0 : (readNumber(form.get('monthly_rent')) ?? 0), deposit: readNumber(form.get('deposit')) ?? 0, due_day: dueDay })
        }}
      >
        <div className="grid gap-6 sm:grid-cols-3">
          {!free && <MoneyField label="Sewa per bulan (Rp)" name="monthly_rent" defaultValue={lease.monthly_rent} error={errors.monthly_rent} />}
          <MoneyField label="Deposit (Rp)" name="deposit" defaultValue={lease.deposit} error={errors.deposit} />
          {!free && <DueDay value={dueDay} onChange={setDueDay} error={errors.due_day} />}
        </div>
        <CheckField label="Gratis, tidak ditagih" checked={free} onChange={(e) => setFree(e.target.checked)} hint="Tagihan yang sudah ada tidak ikut berubah. Kalau mulai membayar, ditagih sejak bulan ini." />
        {save.isSuccess && <SavedNote>Perubahan sewa sudah disimpan. Berlaku untuk tagihan berikutnya.</SavedNote>}
        <FormError error={save.error} />
        <SubmitButton pending={save.isPending}>Simpan perubahan sewa</SubmitButton>
      </form>
    </div>
  )
}

function EndLease({ lease }: { lease: Lease }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const end = useEndLease(lease.id)
  const notStarted = lease.start_date > today()
  const errors = fieldErrors(end.error)

  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className="min-h-11 rounded-control px-3 text-sm font-semibold text-danger transition-colors hover:bg-danger-soft">
        {notStarted ? 'Batalkan sewa' : 'Akhiri sewa'}
      </button>
      <dialog
        ref={dialog}
        aria-label={`Akhiri sewa ${lease.unit_name}`}
        className="m-auto w-[min(28rem,calc(100vw-2.5rem))] rounded-card bg-white p-6 text-ink backdrop:bg-ink/50 md:p-8"
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            end.mutate(notStarted ? lease.start_date : String(new FormData(e.currentTarget).get('end_date')))
          }}
        >
          <h2 className="text-xl font-semibold">{notStarted ? 'Batalkan sewa ini?' : 'Akhiri sewa ini?'}</h2>
          <p className="mt-3 mb-6 leading-relaxed text-muted">
            {lease.unit_name} langsung tampil kosong di website. Riwayatnya tetap tersimpan, tapi sewa ini tidak bisa dilanjutkan lagi.
          </p>
          {!notStarted && <TextField label="Tanggal keluar" name="end_date" type="date" defaultValue={today()} min={lease.start_date} max={today()} error={errors.end_date} />}
          <div className="mt-6">
            <FormError error={end.error} />
          </div>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button type="button" onClick={() => dialog.current?.close()} className="min-h-11 rounded-control bg-surface px-5 text-sm font-semibold">
              Kembali
            </button>
            <button type="submit" disabled={end.isPending} className="min-h-11 rounded-control bg-danger px-5 text-sm font-semibold text-white disabled:opacity-60">
              {end.isPending ? 'Menyimpan...' : notStarted ? 'Batalkan sewa' : 'Akhiri sewa'}
            </button>
          </div>
        </form>
      </dialog>
    </>
  )
}
