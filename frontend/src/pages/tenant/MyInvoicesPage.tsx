import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { AdminState, Card } from '../../components/AdminState'
import { BillingBadge } from '../../components/BillingBadge'
import { DialogActions, DialogButton } from '../../components/DialogButton'
import { FormError, MoneyField, TextField } from '../../components/form'
import { InvoiceAmount } from '../../components/InvoiceAmount'
import { PageTitle } from '../../components/PageTitle'
import { PaymentHistory } from '../../components/PaymentHistory'
import { fieldErrors } from '../../lib/api'
import { invoiceTitle, isOpen, useMyInvoices, usePaymentInfo, useSendProof, type Invoice } from '../../lib/billing'
import { formatRupiah } from '../../lib/catalog'
import { addMonths, today } from '../../lib/dates'
import { shrinkImage } from '../../lib/image'
import { readNumber } from '../../lib/numbers'
import { whatsAppLink } from '../../lib/site'

export function MyInvoicesPage() {
  const { data, error, refetch } = useMyInvoices()
  if (!data) return <AdminState title="Tagihan" error={error} onRetry={() => void refetch()} />

  return (
    <div className="max-w-3xl">
      <PageTitle title="Tagihan" />
      <div className="mt-8 grid gap-4">
        <TransferInfo />
        {data.length === 0 ? (
          <Card>
            <p className="text-muted">Belum ada tagihan. Kalau sudah waktunya, tagihan bulan berikutnya tampil di sini.</p>
          </Card>
        ) : (
          data.map((invoice) => <InvoiceCard key={invoice.id} invoice={invoice} />)
        )}
      </div>
    </div>
  )
}

function TransferInfo() {
  const { data } = usePaymentInfo()
  const [copied, setCopied] = useState(false)
  if (!data) return null
  if (!data.bank_account_number) {
    const chat = whatsAppLink('Halo, saya mau membayar sewa. Transfernya ke rekening mana ya?', data.whatsapp)
    return (
      <Card>
        <p className="leading-relaxed text-muted">Pemilik belum mengisi rekening untuk transfer.</p>
        {chat && (
          <a href={chat} target="_blank" rel="noreferrer" className="mt-2 inline-block rounded py-1 font-semibold underline underline-offset-4">
            Tanyakan lewat WhatsApp
          </a>
        )}
      </Card>
    )
  }
  const Icon = copied ? Check : Copy
  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-card bg-ink p-6 text-white">
      <div>
        <h2 className="text-sm text-white/75">Transfer ke {data.bank_name}</h2>
        <p className="mt-1 text-2xl font-semibold tracking-wide">{data.bank_account_number}</p>
        <p className="mt-1 text-white/75">Atas nama {data.bank_account_name}</p>
      </div>
      <button
        type="button"
        onClick={() => void navigator.clipboard.writeText(data.bank_account_number).then(() => setCopied(true))}
        className="flex min-h-11 items-center gap-2 rounded-control bg-white px-5 text-sm font-semibold text-ink"
      >
        <Icon className="size-4" aria-hidden="true" />
        {copied ? 'Tersalin' : 'Salin nomor'}
      </button>
    </section>
  )
}

function InvoiceCard({ invoice: v }: { invoice: Invoice }) {
  const latest = v.payments[0]
  const open = isOpen(v)

  return (
    <article className="rounded-card bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{invoiceTitle(v)}</h2>
          <p className="mt-1 text-sm text-muted">
            {v.unit_name}, {v.property_name}
          </p>
        </div>
        <BillingBadge status={v.status} />
      </div>
      <InvoiceAmount invoice={v} />
      {open && latest?.status === 'ditolak' && (
        <p className="mt-4 rounded-control bg-danger-soft px-4 py-3 text-sm font-medium text-danger">
          Bukti terakhir ditolak. Alasannya: {latest.reject_reason}
        </p>
      )}
      {v.status === 'menunggu' && <p className="mt-4 text-sm leading-relaxed text-muted">Bukti sudah terkirim. Status berubah setelah pemilik memeriksanya.</p>}
      <PaymentHistory payments={v.payments.filter((p) => p.status !== 'ditolak')} />
      {open && (
        <div className="mt-5">
          <ProofDialog invoice={v} />
        </div>
      )}
    </article>
  )
}

function ProofDialog({ invoice }: { invoice: Invoice }) {
  const send = useSendProof(invoice.id)
  const [file, setFile] = useState<File | null>(null)
  const [missing, setMissing] = useState(false)
  const errors = fieldErrors(send.error)
  const max = today()

  return (
    <DialogButton label="Kirim bukti bayar" title={`Bukti bayar ${invoiceTitle(invoice)}`} look="primary">
      {(close) => (
        <form
          noValidate
          className="grid gap-6"
          onSubmit={(e) => {
            e.preventDefault()
            const form = new FormData(e.currentTarget)
            const paidOn = String(form.get('paid_on'))
            const amount = readNumber(form.get('amount')) ?? 0
            setMissing(!file)
            if (file) void shrinkImage(file).then((proof) => send.mutate({ proof, paidOn, amount }, { onSuccess: close }))
          }}
        >
          <p className="leading-relaxed text-muted">Pastikan jumlah, tanggal, dan nama penerima terlihat jelas di fotonya.</p>
          <MoneyField
            key={invoice.remaining}
            label="Jumlah yang ditransfer (Rp)"
            name="amount"
            defaultValue={invoice.remaining}
            hint={`Sisa tagihan ${formatRupiah(invoice.remaining)}. Boleh dibayar sebagian.`}
            error={errors.amount}
          />
          <TextField
            label="Foto atau tangkapan layar"
            type="file"
            accept="image/*"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null)
              setMissing(false)
            }}
            error={missing ? 'Pilih satu foto.' : errors.proof}
          />
          <TextField label="Tanggal transfer" name="paid_on" type="date" defaultValue={max} min={addMonths(max, -3)} max={max} error={errors.paid_on} />
          <FormError error={send.error} />
          <DialogActions close={close} pending={send.isPending} action="Kirim bukti" />
        </form>
      )}
    </DialogButton>
  )
}
