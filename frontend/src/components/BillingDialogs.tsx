import { useState } from 'react'
import { useUnitsOverview } from '../lib/admin'
import { fieldErrors } from '../lib/api'
import {
  invoiceTitle, methodLabel, useAcceptPayment, useAddInvoice, useCancelInvoice, useRecordPayment, useRejectPayment, useSaveInvoice,
  type Invoice, type Payment, type PaymentMethod,
} from '../lib/billing'
import { formatRupiah } from '../lib/catalog'
import { today } from '../lib/dates'
import { readNumber } from '../lib/numbers'
import { ChoiceGroup } from './ChoiceGroup'
import { DialogActions, DialogButton } from './DialogButton'
import { FormError, MoneyField, SelectField, TextArea, TextField } from './form'

const methods = Object.entries(methodLabel).map(([value, label]) => ({ value, label }))

/** Tagihan di luar sewa bulanan. Tanpa `leaseId`, pemilik memilih penyewanya dulu. */
export function AddInvoiceDialog({ leaseId, look = 'quiet' }: { leaseId?: number; look?: 'primary' | 'quiet' }) {
  const add = useAddInvoice()
  const errors = fieldErrors(add.error)
  return (
    <DialogButton label="Tambah tagihan" title="Tambah tagihan" look={look}>
      {(close) => (
        <form
          noValidate
          className="grid gap-6"
          onSubmit={(e) => {
            e.preventDefault()
            const element = e.currentTarget
            const form = new FormData(element)
            add.mutate(
              {
                lease_id: leaseId ?? Number(form.get('lease_id')),
                description: String(form.get('description')).trim(),
                amount: readNumber(form.get('amount')) ?? 0,
                due_date: String(form.get('due_date')),
              },
              {
                onSuccess: () => {
                  close()
                  element.reset()
                },
              },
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
      )}
    </DialogButton>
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

export function RecordPaymentDialog({ invoice }: { invoice: Invoice }) {
  const record = useRecordPayment(invoice.id)
  const [method, setMethod] = useState<string>('transfer')
  const errors = fieldErrors(record.error)
  return (
    <DialogButton label="Catat pembayaran" title={`Pembayaran ${invoice.tenant_name}`}>
      {(close) => (
        <form
          noValidate
          className="grid gap-6"
          onSubmit={(e) => {
            e.preventDefault()
            const form = new FormData(e.currentTarget)
            record.mutate(
              { method: method as PaymentMethod, amount: readNumber(form.get('amount')) ?? 0, paid_on: String(form.get('paid_on')), note: String(form.get('note')).trim() },
              { onSuccess: close },
            )
          }}
        >
          <p className="leading-relaxed text-muted">
            {invoiceTitle(invoice)}, sisa {formatRupiah(invoice.remaining)}. Kalau baru dibayar sebagian, ubah jumlahnya.
          </p>
          <ChoiceGroup legend="Cara bayar" name={`cara-${invoice.id}`} value={method} options={methods} onChange={setMethod} />
          {/* key membuat jumlahnya mengikuti sisa terbaru setelah pembayaran sebelumnya. */}
          <MoneyField key={invoice.remaining} label="Jumlah diterima (Rp)" name="amount" defaultValue={invoice.remaining} error={errors.amount} />
          <TextField label="Tanggal diterima" name="paid_on" type="date" defaultValue={today()} max={today()} error={errors.paid_on} />
          <TextField label="Catatan (boleh kosong)" name="note" maxLength={300} autoComplete="off" hint="Ikut tercetak di kwitansi." error={errors.note} />
          <FormError error={record.error} />
          <DialogActions close={close} pending={record.isPending} action="Simpan pembayaran" />
        </form>
      )}
    </DialogButton>
  )
}

export function EditInvoiceDialog({ invoice }: { invoice: Invoice }) {
  const save = useSaveInvoice(invoice.id)
  const errors = fieldErrors(save.error)
  return (
    <DialogButton label="Ubah" title="Ubah tagihan ini">
      {(close) => (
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
      )}
    </DialogButton>
  )
}

export function CancelInvoiceDialog({ invoice }: { invoice: Invoice }) {
  const cancel = useCancelInvoice(invoice.id, 'cancel')
  return (
    <DialogButton label="Batalkan" title="Batalkan tagihan ini?" look="danger">
      {(close) => (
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
      )}
    </DialogButton>
  )
}

export function AcceptPaymentDialog({ payment }: { payment: Payment }) {
  const accept = useAcceptPayment(payment.id)
  const errors = fieldErrors(accept.error)
  return (
    <DialogButton label="Uang sudah masuk" title={`Terima pembayaran ${payment.tenant_name}`} look="primary">
      {(close) => (
        <form
          noValidate
          className="grid gap-6"
          onSubmit={(e) => {
            e.preventDefault()
            const form = new FormData(e.currentTarget)
            accept.mutate({ amount: readNumber(form.get('amount')) ?? 0, note: String(form.get('note')).trim() }, { onSuccess: close })
          }}
        >
          <MoneyField label="Jumlah yang masuk (Rp)" name="amount" defaultValue={payment.amount} hint="Samakan dengan mutasi rekening." error={errors.amount} />
          <TextField label="Catatan (boleh kosong)" name="note" maxLength={300} autoComplete="off" hint="Ikut tercetak di kwitansi." error={errors.note} />
          <FormError error={accept.error} />
          <DialogActions close={close} pending={accept.isPending} action="Terima pembayaran" />
        </form>
      )}
    </DialogButton>
  )
}

type Rejectable = { id: number; amount: number; status: string }

/** Menolak bukti, atau membatalkan pembayaran yang telanjur dicatat. */
export function RejectPaymentDialog({ payment }: { payment: Rejectable }) {
  const reject = useRejectPayment(payment.id)
  const label = payment.status === 'diterima' ? 'Batalkan pembayaran' : 'Tolak'
  return (
    <DialogButton label={label} title={`${label} ${formatRupiah(payment.amount)}?`} look="danger">
      {(close) => (
        <form
          noValidate
          className="grid gap-6"
          onSubmit={(e) => {
            e.preventDefault()
            reject.mutate(String(new FormData(e.currentTarget).get('reason')), { onSuccess: close })
          }}
        >
          <p className="leading-relaxed text-muted">
            {payment.status === 'diterima' ? 'Jumlah ini kembali menjadi sisa tagihan, dan kwitansinya tidak bisa diunduh lagi.' : 'Penyewa melihat alasan ini dan bisa mengirim bukti lagi.'}
          </p>
          <TextArea label="Alasan" name="reason" rows={3} maxLength={300} hint="Misalnya fotonya buram atau salah catat." error={fieldErrors(reject.error).reason} />
          <FormError error={reject.error} />
          <DialogActions close={close} pending={reject.isPending} action={label} danger />
        </form>
      )}
    </DialogButton>
  )
}
