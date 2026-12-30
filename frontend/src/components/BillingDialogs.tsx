import { useState } from 'react'
import { useUnitsOverview } from '../lib/admin'
import { fieldErrors } from '../lib/api'
import {
  invoiceTitle, isOpen, methodLabel, proofUrl, useAcceptPayment, useAddInvoice, useCancelInvoice, useOpenInvoices, useRecordPayment, useRejectPayment, useSaveInvoice,
  type Invoice, type Payment, type PaymentMethod,
} from '../lib/billing'
import { formatRupiah } from '../lib/catalog'
import { dueText, today } from '../lib/dates'
import { readNumber } from '../lib/numbers'
import { ChoiceGroup } from './ChoiceGroup'
import { DialogActions, DialogButton, type Look } from './DialogButton'
import { FormError, MoneyField, SelectField, TextArea, TextField } from './form'
import { Skeleton } from './Loading'
import { SearchBox } from './SearchBox'

const methods = Object.entries(methodLabel).map(([value, label]) => ({ value, label }))
type Close = { close: () => void }

/** Tagihan di luar sewa bulanan. Tanpa `leaseId`, pemilik memilih penyewanya dulu. */
export function AddInvoiceDialog({ leaseId, look = 'quiet' }: { leaseId?: number; look?: Look }) {
  return (
    <DialogButton label="Tambah tagihan" title="Tambah tagihan" look={look}>
      {(close) => <AddInvoiceForm leaseId={leaseId} close={close} />}
    </DialogButton>
  )
}

function AddInvoiceForm({ leaseId, close }: Close & { leaseId?: number }) {
  const add = useAddInvoice()
  const errors = fieldErrors(add.error)
  return (
    <form
      noValidate
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        add.mutate(
          {
            lease_id: leaseId ?? Number(form.get('lease_id')),
            description: String(form.get('description')).trim(),
            amount: readNumber(form.get('amount')) ?? 0,
            due_date: String(form.get('due_date')),
          },
          { onSuccess: close },
        )
      }}
    >
      <p className="leading-relaxed text-muted">Untuk biaya di luar sewa bulanan, atau tunggakan dari sebelum memakai aplikasi ini.</p>
      {leaseId === undefined && <TenantPicker error={errors.lease_id} />}
      <TextField label="Untuk apa" name="description" maxLength={100} autoComplete="off" hint="Misalnya Listrik Januari atau Tunggakan Desember." error={errors.description} />
      <MoneyField label="Jumlah (Rp)" name="amount" error={errors.amount} />
      <TextField label="Jatuh tempo" name="due_date" type="date" defaultValue={today()} error={errors.due_date} />
      <FormError error={add.error} />
      <DialogActions close={close} pending={add.isPending} action="Simpan tagihan" />
    </form>
  )
}

function TenantPicker({ error }: { error?: string }) {
  const { data } = useUnitsOverview()
  return (
    <SelectField label="Penyewa" name="lease_id" defaultValue="" error={error}>
      <option value="">{data ? 'Pilih penyewa' : 'Memuat...'}</option>
      {data?.map(
        (u) =>
          u.occupant && (
            <option key={u.occupant.lease_id} value={u.occupant.lease_id}>
              {u.name}, {u.occupant.name}
            </option>
          ),
      )}
    </SelectField>
  )
}

/** Mencatat pembayaran. Tanpa `invoice`, pemilik mencari tagihannya dulu. */
export function RecordPaymentDialog({ invoice, look = 'quiet' }: { invoice?: Invoice; look?: Look }) {
  return (
    <DialogButton label="Catat pembayaran" title="Catat pembayaran" look={look}>
      {(close) => (invoice ? <RecordPaymentForm invoice={invoice} close={close} /> : <PickInvoice close={close} />)}
    </DialogButton>
  )
}

function PickInvoice({ close }: Close) {
  const { data, error } = useOpenInvoices()
  const [q, setQ] = useState('')
  const [chosen, setChosen] = useState<Invoice>()
  if (chosen) return <RecordPaymentForm invoice={chosen} close={close} onBack={() => setChosen(undefined)} />
  if (error) return <FormError error={error} />
  if (!data) return <Skeleton />
  const payable = data.filter(isOpen)
  if (payable.length === 0) return <p className="leading-relaxed text-muted">Tidak ada tagihan yang belum dibayar. Untuk uang di luar sewa, tambahkan tagihannya dulu di halaman Tagihan.</p>
  const shown = payable.filter((v) => [v.tenant_name, v.unit_name, invoiceTitle(v)].join(' ').toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="grid gap-4">
      <p className="text-muted">Siapa yang membayar?</p>
      {payable.length > 5 && <SearchBox label="Cari nama atau kamar" value={q} onSearch={setQ} />}
      <ul className="-mx-3 grid">
        {shown.map((v) => (
          <li key={v.id}>
            <button type="button" onClick={() => setChosen(v)} className="flex w-full items-center justify-between gap-4 rounded-control px-3 py-3 text-left transition-colors hover:bg-surface">
              <span className="min-w-0">
                <span className="block font-semibold">{v.tenant_name}</span>
                <span className="block text-sm text-muted">
                  {v.unit_name}, {invoiceTitle(v)}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block font-semibold tabular-nums">{formatRupiah(v.remaining)}</span>
                <span className={`block text-sm ${v.status === 'telat' ? 'font-medium text-danger' : 'text-muted'}`}>{dueText(v.due_date)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="text-muted">Tidak ada yang cocok dengan "{q}".</p>}
    </div>
  )
}

function RecordPaymentForm({ invoice, close, onBack }: Close & { invoice: Invoice; onBack?: () => void }) {
  const record = useRecordPayment(invoice.id)
  const [method, setMethod] = useState<string>('transfer')
  const [amount, setAmount] = useState(invoice.remaining)
  const errors = fieldErrors(record.error)
  const left = invoice.remaining - amount
  return (
    <form
      noValidate
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        record.mutate({ method: method as PaymentMethod, amount, paid_on: String(form.get('paid_on')), note: String(form.get('note')).trim() }, { onSuccess: close })
      }}
    >
      <div className="flex items-start justify-between gap-4 rounded-control bg-surface px-4 py-3">
        <div className="min-w-0">
          <p className="font-semibold">{invoice.tenant_name}</p>
          <p className="text-sm leading-relaxed text-muted">
            {invoice.unit_name}, {invoiceTitle(invoice)}
          </p>
        </div>
        {onBack && (
          <button type="button" onClick={onBack} className="-my-1 min-h-11 shrink-0 rounded-control px-2 text-sm font-semibold underline underline-offset-4">
            Ganti
          </button>
        )}
      </div>
      <MoneyField
        label="Jumlah diterima (Rp)"
        name="amount"
        defaultValue={invoice.remaining}
        onChange={(e) => setAmount(readNumber(e.target.value) ?? 0)}
        hint={left > 0 ? `Setelah ini masih tersisa ${formatRupiah(left)}.` : left === 0 ? 'Tagihannya langsung lunas.' : `Melebihi sisa tagihan ${formatRupiah(invoice.remaining)}.`}
        error={errors.amount}
      />
      <ChoiceGroup legend="Cara bayar" name="cara" value={method} options={methods} onChange={setMethod} />
      <TextField label="Tanggal diterima" name="paid_on" type="date" defaultValue={today()} max={today()} error={errors.paid_on} />
      <TextField label="Catatan (boleh kosong)" name="note" maxLength={300} autoComplete="off" hint="Ikut tercetak di kwitansi." error={errors.note} />
      <FormError error={record.error} />
      <DialogActions close={close} pending={record.isPending} action="Simpan pembayaran" />
    </form>
  )
}

export function EditInvoiceDialog({ invoice }: { invoice: Invoice }) {
  return (
    <DialogButton label="Ubah tagihan" title="Ubah tagihan ini">
      {(close) => <EditInvoiceForm invoice={invoice} close={close} />}
    </DialogButton>
  )
}

function EditInvoiceForm({ invoice, close }: Close & { invoice: Invoice }) {
  const save = useSaveInvoice(invoice.id)
  const errors = fieldErrors(save.error)
  return (
    <form
      noValidate
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        save.mutate({ amount: readNumber(form.get('amount')) ?? 0, due_date: String(form.get('due_date')) }, { onSuccess: close })
      }}
    >
      <p className="leading-relaxed text-muted">
        {invoice.paid > 0
          ? `Sudah dibayar ${formatRupiah(invoice.paid)}. Kalau sisanya direlakan, isi jumlah yang sama supaya tagihannya lunas.`
          : 'Hanya mengubah tagihan ini. Untuk mengubah harga sewa seterusnya, buka halaman penyewa.'}
      </p>
      <MoneyField label="Jumlah (Rp)" name="amount" defaultValue={invoice.amount} error={errors.amount} />
      <TextField label="Jatuh tempo" name="due_date" type="date" defaultValue={invoice.due_date} error={errors.due_date} />
      <FormError error={save.error} />
      <DialogActions close={close} pending={save.isPending} action="Simpan" />
    </form>
  )
}

export function CancelInvoiceDialog({ invoice }: { invoice: Invoice }) {
  return (
    <DialogButton label="Batalkan tagihan" title="Batalkan tagihan ini?" look="danger">
      {(close) => <CancelInvoiceForm invoice={invoice} close={close} />}
    </DialogButton>
  )
}

function CancelInvoiceForm({ invoice, close }: Close & { invoice: Invoice }) {
  const cancel = useCancelInvoice(invoice.id, 'cancel')
  return (
    <form
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        cancel.mutate(undefined, { onSuccess: close })
      }}
    >
      <p className="leading-relaxed text-muted">
        {invoice.tenant_name} tidak perlu membayar {invoiceTitle(invoice)}, dan tagihannya tidak ikut laporan. Kamu masih bisa mengaktifkannya lagi.
      </p>
      <FormError error={cancel.error} />
      <DialogActions close={close} pending={cancel.isPending} action="Batalkan tagihan" danger />
    </form>
  )
}

export function AcceptPaymentDialog({ payment }: { payment: Payment }) {
  return (
    <DialogButton label="Uang sudah masuk" title={`Terima pembayaran ${payment.tenant_name}`} look="primary">
      {(close) => <AcceptPaymentForm payment={payment} close={close} />}
    </DialogButton>
  )
}

function AcceptPaymentForm({ payment, close }: Close & { payment: Payment }) {
  const accept = useAcceptPayment(payment.id)
  const errors = fieldErrors(accept.error)
  return (
    <form
      noValidate
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        accept.mutate({ amount: readNumber(form.get('amount')) ?? 0, note: String(form.get('note')).trim() }, { onSuccess: close })
      }}
    >
      {payment.has_proof && <img src={proofUrl(payment.id)} alt="Bukti transfer" className="max-h-60 w-full rounded-control bg-surface object-contain" />}
      <MoneyField label="Jumlah yang masuk (Rp)" name="amount" defaultValue={payment.amount} hint="Samakan dengan mutasi rekening." error={errors.amount} />
      <TextField label="Catatan (boleh kosong)" name="note" maxLength={300} autoComplete="off" hint="Ikut tercetak di kwitansi." error={errors.note} />
      <FormError error={accept.error} />
      <DialogActions close={close} pending={accept.isPending} action="Terima pembayaran" />
    </form>
  )
}

type Rejectable = { id: number; amount: number; status: string }

/** Menolak bukti, atau membatalkan pembayaran yang telanjur dicatat. */
export function RejectPaymentDialog({ payment }: { payment: Rejectable }) {
  const label = payment.status === 'diterima' ? 'Batalkan pembayaran' : 'Tolak'
  return (
    <DialogButton label={label} title={`${label} ${formatRupiah(payment.amount)}?`} look="danger">
      {(close) => <RejectPaymentForm payment={payment} action={label} close={close} />}
    </DialogButton>
  )
}

function RejectPaymentForm({ payment, action, close }: Close & { payment: Rejectable; action: string }) {
  const accepted = payment.status === 'diterima'
  const reject = useRejectPayment(payment.id, accepted)
  return (
    <form
      noValidate
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        reject.mutate(String(new FormData(e.currentTarget).get('reason')), { onSuccess: close })
      }}
    >
      <p className="leading-relaxed text-muted">
        {accepted ? 'Jumlah ini kembali menjadi sisa tagihan, dan kwitansinya tidak bisa diunduh lagi.' : 'Penyewa melihat alasan ini dan bisa mengirim bukti lagi.'}
      </p>
      <TextArea label="Alasan" name="reason" rows={3} maxLength={300} hint="Misalnya fotonya buram atau salah catat." error={fieldErrors(reject.error).reason} />
      <FormError error={reject.error} />
      <DialogActions close={close} pending={reject.isPending} action={action} danger />
    </form>
  )
}
