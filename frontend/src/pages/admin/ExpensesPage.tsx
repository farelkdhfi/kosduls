import { useSearchParams } from 'react-router'
import { AdminState, Card } from '../../components/AdminState'
import { ConfirmButton } from '../../components/ConfirmButton'
import { DialogActions, DialogButton } from '../../components/DialogButton'
import { FormError, MoneyField, SelectField, TextField } from '../../components/form'
import { PageTitle } from '../../components/PageTitle'
import { Pagination } from '../../components/Pagination'
import { byName, useProperties, useRemove } from '../../lib/admin'
import { fieldErrors, type PageMeta } from '../../lib/api'
import { formatRupiah } from '../../lib/catalog'
import { addMonths, formatDate, formatPeriod, today } from '../../lib/dates'
import { readNumber } from '../../lib/numbers'
import { useExpenses, useSaveExpense, type Expense } from '../../lib/reports'

const categories = ['Listrik', 'Air', 'Internet', 'Kebersihan', 'Perbaikan', 'Perlengkapan', 'Gaji', 'Pajak', 'Lainnya']

const kinds = [
  { value: '', label: 'Semua' },
  { value: 'kos', label: 'Kos' },
  { value: 'kontrakan', label: 'Kontrakan' },
  { value: 'umum', label: 'Umum' },
]

export function ExpensesPage() {
  const [params, setParams] = useSearchParams()
  const current = today().slice(0, 7)
  const months = Array.from({ length: 24 }, (_, i) => addMonths(`${current}-01`, -i).slice(0, 7))
  const chosen = params.get('bulan')
  const month = chosen === 'semua' ? '' : (months.find((m) => m === chosen) ?? current)
  const page = Math.max(1, Number.parseInt(params.get('hal') ?? '1') || 1)
  const kind = kinds.find((k) => k.value === params.get('jenis'))?.value ?? ''
  const { data, error, refetch } = useExpenses(month, kind, page)
  if (!data) return <AdminState title="Pengeluaran" error={error} onRetry={() => void refetch()} />
  const go = (next: { bulan?: string; jenis?: string; hal?: string }) => {
    const all = { bulan: month || 'semua', jenis: kind, ...next }
    setParams(Object.entries(all).filter(([, v]) => v) as [string, string][])
  }
  const meta = data.meta as PageMeta & { total_amount: number }

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageTitle title="Pengeluaran" />
        <ExpenseDialog />
      </div>
      <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
        <div className="grid grid-cols-2 gap-3">
          <SelectField label="Bulan" value={month || 'semua'} onChange={(e) => go({ bulan: e.target.value })}>
            <option value="semua">Semua bulan</option>
            {months.map((m) => (
              <option key={m} value={m}>
                {formatPeriod(m)}
              </option>
            ))}
          </SelectField>
          <SelectField label="Untuk" value={kind} onChange={(e) => go({ jenis: e.target.value })}>
            {kinds.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </SelectField>
        </div>
        <p>
          <span className="text-sm text-muted">Total</span> <span className="text-xl font-semibold tracking-tight">{formatRupiah(meta.total_amount)}</span>
        </p>
      </div>
      <div className="mt-6">
        <Card>
          {data.data.length === 0 ? (
            <p className="text-muted">{month || kind ? 'Tidak ada pengeluaran yang cocok dengan pilihan ini.' : 'Belum ada pengeluaran yang dicatat.'}</p>
          ) : (
            <ul className="-my-4 divide-y divide-line">
              {data.data.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="font-semibold">{e.category}</p>
                    <p className="text-sm leading-relaxed text-muted">
                      {formatDate(e.spent_on)}, {e.property_name || 'umum'}
                      {e.description && `. ${e.description}`}
                    </p>
                  </div>
                  <p className="font-semibold tabular-nums">{formatRupiah(e.amount)}</p>
                  <div className="flex">
                    <ExpenseDialog expense={e} />
                    <DeleteExpense expense={e} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <Pagination page={page} pages={Math.ceil(meta.total / meta.per_page)} onChange={(hal) => go({ hal: String(hal) })} />
    </div>
  )
}

function ExpenseDialog({ expense }: { expense?: Expense }) {
  const save = useSaveExpense(expense?.id)
  const properties = useProperties()
  const errors = fieldErrors(save.error)

  return (
    <DialogButton label={expense ? 'Ubah' : 'Catat pengeluaran'} title={expense ? 'Ubah pengeluaran' : 'Catat pengeluaran'} look={expense ? 'quiet' : 'primary'}>
      {(close) => (
        <form
          noValidate
          className="grid gap-6"
          onSubmit={(e) => {
            e.preventDefault()
            const element = e.currentTarget
            const form = new FormData(element)
            save.mutate(
              {
                category: String(form.get('category')).trim(),
                description: String(form.get('description')).trim(),
                amount: readNumber(form.get('amount')) ?? 0,
                spent_on: String(form.get('spent_on')),
                property_id: readNumber(form.get('property_id')),
              },
              {
                onSuccess: () => {
                  close()
                  if (!expense) element.reset()
                },
              },
            )
          }}
        >
          <TextField label="Untuk apa" name="category" list="kategori" maxLength={50} autoComplete="off" defaultValue={expense?.category} hint="Pilih dari daftar atau tulis sendiri." error={errors.category} />
          <datalist id="kategori">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <MoneyField label="Jumlah (Rp)" name="amount" defaultValue={expense?.amount} error={errors.amount} />
          <TextField label="Tanggal" name="spent_on" type="date" defaultValue={expense?.spent_on ?? today()} max={today()} error={errors.spent_on} />
          {/* key membuat pilihan yang tersimpan muncul setelah daftar properti selesai dimuat. */}
          <SelectField key={properties.data ? 'siap' : 'memuat'} label="Properti" name="property_id" defaultValue={expense?.property_id ?? ''} error={errors.property_id}>
            <option value="">Umum, bukan untuk satu properti</option>
            {[...(properties.data ?? [])].sort(byName).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectField>
          <TextField label="Keterangan (boleh kosong)" name="description" maxLength={300} autoComplete="off" defaultValue={expense?.description} error={errors.description} />
          <FormError error={save.error} />
          <DialogActions close={close} pending={save.isPending} action="Simpan" />
        </form>
      )}
    </DialogButton>
  )
}

function DeleteExpense({ expense }: { expense: Expense }) {
  const remove = useRemove()
  return (
    <ConfirmButton
      label="Hapus"
      title={`Hapus ${expense.category} ${formatRupiah(expense.amount)}?`}
      text="Catatan ini hilang permanen, dan laporan bulannya ikut berubah."
      action="Hapus pengeluaran"
      pending={remove.isPending}
      error={remove.error}
      onConfirm={() => remove.mutate(`/admin/expenses/${expense.id}`)}
    />
  )
}
