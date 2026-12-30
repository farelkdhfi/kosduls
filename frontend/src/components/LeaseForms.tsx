import { useState } from 'react'
import { Link } from 'react-router'
import { fieldErrors } from '../lib/api'
import { formatRupiah } from '../lib/catalog'
import { addMonths, formatDate, formatPeriod, periodsBetween, today } from '../lib/dates'
import { firstInvoice } from '../lib/firstInvoice'
import { laterOf, useLeaseDraft } from '../lib/leaseDraft'
import { readNumber } from '../lib/numbers'
import { useAvailableUnits, useEndLease, useSaveLease, useSettings, useStartLease, type AvailableUnit, type Lease, type Settings } from '../lib/tenancy'
import { DialogActions, DialogButton } from './DialogButton'
import { CheckField, FormError, MoneyField, SelectField, SubmitButton, TextField } from './form'

const days = Array.from({ length: 31 }, (_, i) => i + 1)
const shift = (period: string, months: number) => addMonths(`${period}-01`, months).slice(0, 7)

type FieldsProps = { draft: ReturnType<typeof useLeaseDraft>; units: AvailableUnit[]; settings: Settings; errors: Record<string, string> }

export function LeaseFields({ draft: d, units, settings, errors }: FieldsProps) {
  const properties = [...new Set(units.map((u) => u.property_name))]
  return (
    <>
      <SelectField label="Kamar atau rumah" value={d.unit?.id ?? ''} onChange={(e) => d.pickUnit(Number(e.target.value))} error={errors.unit_id}>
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
      <CheckField label="Gratis, tidak ditagih" checked={d.free} onChange={(e) => d.setFree(e.target.checked)} hint="Untuk keluarga atau penjaga. Bisa diubah kapan saja." />
      <div className="grid gap-6 sm:grid-cols-2">
        <TextField label="Tanggal masuk" type="date" value={d.date} max={addMonths(today(), 3)} onChange={(e) => d.pickDate(e.target.value)} error={errors.start_date} />
        {!d.free && <DueDay value={d.dueDay} onChange={d.setDueDay} error={errors.due_day} />}
        {/* key membuat harga ikut berganti saat hunian lain dipilih. */}
        {!d.free && (
          <MoneyField key={d.unit?.id} label="Sewa per bulan (Rp)" name="monthly_rent" defaultValue={d.unit?.monthly_price} onChange={(e) => d.setRent(readNumber(e.target.value) ?? 0)} error={errors.monthly_rent} />
        )}
        <MoneyField label="Deposit (Rp)" name="deposit" defaultValue={settings.default_deposit} hint="Isi 0 kalau tanpa deposit." error={errors.deposit} />
      </div>
      {d.canChooseStart && (
        <SelectField
          label="Mulai ditagih bulan"
          value={d.billingStart}
          onChange={(e) => d.setBillingStart(e.target.value)}
          hint="Kalau bulan ini sudah lunas, pilih bulan depan. Kalau ada bulan lalu yang belum dibayar, pilih bulan itu."
          error={errors.billing_start}
        >
          {periodsBetween(laterOf(d.firstMonth, shift(d.thisMonth, -24)), shift(d.thisMonth, 12)).map((p) => (
            <option key={p} value={p}>
              {formatPeriod(p)}
            </option>
          ))}
        </SelectField>
      )}
      {!d.free && d.unit && d.date && d.rent > 0 && <FirstInvoice draft={d} />}
    </>
  )
}

/** Akibat dari isian di atas, supaya tidak ada tagihan yang mengejutkan. */
function FirstInvoice({ draft: d }: { draft: FieldsProps['draft'] }) {
  const first = firstInvoice({ start: d.date, billingStart: d.billingStart, dueDay: d.dueDay, rent: d.rent })
  const late = first.due < today()
  return (
    <p role="status" className={`rounded-control px-4 py-3 leading-relaxed ${late ? 'bg-danger-soft' : 'bg-sky-soft'}`}>
      <span className="font-semibold">Tagihan pertama {formatRupiah(first.amount)}</span>, untuk {formatPeriod(first.month)}, jatuh tempo {formatDate(first.due)}.
      {first.partial && ' Bulan pertama dihitung per hari, karena jatuh temponya berbeda dari tanggal masuk.'}
      {late && ' Tanggalnya sudah lewat, jadi langsung tercatat telat. Kalau sudah dibayar, pilih mulai ditagih bulan berikutnya.'}
    </p>
  )
}

export const NoRoomLeft = () => (
  <p className="leading-relaxed text-muted">
    Semua kamar dan rumah sedang terisi atau diperbaiki.{' '}
    <Link to="/admin/unit" className="rounded font-semibold text-ink underline underline-offset-4">
      Tambah kamar atau rumah
    </Link>
  </p>
)

/** Untuk penyewa yang sudah tercatat. */
export function StartLease({ tenantId, unitId }: { tenantId: number; unitId?: number }) {
  const units = useAvailableUnits()
  const settings = useSettings()
  const failed = units.error ?? settings.error
  if (failed) return <FormError error={failed} />
  if (!units.data || !settings.data) return <p className="text-muted">Memuat...</p>
  if (units.data.length === 0) return <NoRoomLeft />
  return <StartLeaseForm tenantId={tenantId} units={units.data} settings={settings.data} initialUnit={unitId} />
}

type StartProps = { tenantId: number; units: AvailableUnit[]; settings: Settings; initialUnit?: number }

function StartLeaseForm({ tenantId, units, settings, initialUnit }: StartProps) {
  const start = useStartLease()
  const draft = useLeaseDraft(units, settings, initialUnit)
  return (
    <form
      noValidate
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        start.mutate(draft.toInput(new FormData(e.currentTarget), tenantId))
      }}
    >
      <LeaseFields draft={draft} units={units} settings={settings} errors={fieldErrors(start.error)} />
      <FormError error={start.error} />
      <SubmitButton pending={start.isPending} pendingText="Menyimpan...">
        Mulai sewa
      </SubmitButton>
    </form>
  )
}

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

export function EditLeaseDialog({ lease }: { lease: Lease }) {
  return (
    <DialogButton label="Ubah sewa" title={`Ubah sewa ${lease.unit_name}`}>
      {(close) => <EditLeaseForm lease={lease} close={close} />}
    </DialogButton>
  )
}

function EditLeaseForm({ lease, close }: { lease: Lease; close: () => void }) {
  const save = useSaveLease(lease.id)
  const [dueDay, setDueDay] = useState(lease.due_day)
  const [free, setFree] = useState(lease.monthly_rent === 0)
  const errors = fieldErrors(save.error)
  return (
    <form
      noValidate
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        save.mutate({ monthly_rent: free ? 0 : (readNumber(form.get('monthly_rent')) ?? 0), deposit: readNumber(form.get('deposit')) ?? 0, due_day: dueDay }, { onSuccess: close })
      }}
    >
      <p className="leading-relaxed text-muted">Berlaku untuk tagihan berikutnya. Tagihan yang sudah ada diubah di halaman Tagihan.</p>
      <CheckField label="Gratis, tidak ditagih" checked={free} onChange={(e) => setFree(e.target.checked)} hint="Kalau nanti mulai membayar, ditagih sejak bulan itu." />
      {!free && <MoneyField label="Sewa per bulan (Rp)" name="monthly_rent" defaultValue={lease.monthly_rent} error={errors.monthly_rent} />}
      {!free && <DueDay value={dueDay} onChange={setDueDay} error={errors.due_day} />}
      <MoneyField label="Deposit (Rp)" name="deposit" defaultValue={lease.deposit} error={errors.deposit} />
      <FormError error={save.error} />
      <DialogActions close={close} pending={save.isPending} action="Simpan" />
    </form>
  )
}

export function EndLeaseDialog({ lease }: { lease: Lease }) {
  const label = lease.start_date > today() ? 'Batalkan sewa' : 'Akhiri sewa'
  return (
    <DialogButton label={label} title={`${label} ${lease.unit_name}?`} look="danger">
      {(close) => <EndLeaseForm lease={lease} action={label} close={close} />}
    </DialogButton>
  )
}

function EndLeaseForm({ lease, action, close }: { lease: Lease; action: string; close: () => void }) {
  const end = useEndLease(lease.id)
  const notStarted = lease.start_date > today()
  return (
    <form
      noValidate
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        end.mutate(notStarted ? lease.start_date : String(new FormData(e.currentTarget).get('end_date')), { onSuccess: close })
      }}
    >
      <p className="leading-relaxed text-muted">
        {lease.unit_name} langsung tampil kosong. Riwayat dan tunggakannya tetap tersimpan, tapi sewa ini tidak bisa dilanjutkan lagi.
      </p>
      {!notStarted && <TextField label="Tanggal keluar" name="end_date" type="date" defaultValue={today()} min={lease.start_date} max={today()} error={fieldErrors(end.error).end_date} />}
      <FormError error={end.error} />
      <DialogActions close={close} pending={end.isPending} action={action} danger />
    </form>
  )
}
