import { useSearchParams } from 'react-router'
import { AdminState, Card, Empty, Refreshing } from '../../components/AdminState'
import { ConfirmButton } from '../../components/ConfirmButton'
import { ExpenseDialog } from '../../components/ExpenseDialog'
import { SelectField } from '../../components/form'
import { PageTitle } from '../../components/PageTitle'
import { Pagination } from '../../components/Pagination'
import { useRemove } from '../../lib/admin'
import type { PageMeta } from '../../lib/api'
import { formatRupiah } from '../../lib/catalog'
import { addMonths, formatDate, formatPeriod, today } from '../../lib/dates'
import { useExpenses, type Expense } from '../../lib/reports'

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
  const { data, error, isPlaceholderData, refetch } = useExpenses(month, kind, page)
  if (!data) return <AdminState title="Pengeluaran" error={error} onRetry={() => void refetch()} />
  const go = (next: { bulan?: string; jenis?: string; hal?: string }) => {
    const all = { bulan: month || 'semua', jenis: kind, ...next }
    setParams(Object.entries(all).filter(([, v]) => v) as [string, string][])
  }
  const meta = data.meta as PageMeta & { total_amount: number }

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageTitle title="Pengeluaran">Biaya yang dicatat di sini ikut dihitung di laporan.</PageTitle>
        <ExpenseDialog look="primary" />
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
      <Refreshing when={isPlaceholderData}>
        <div className="mt-6">
          {data.data.length === 0 ? (
            <Empty title={month ? `Belum ada pengeluaran di ${formatPeriod(month)}` : 'Belum ada pengeluaran'}>{kind ? 'Coba pilih Semua di kolom Untuk.' : 'Catat biaya listrik, perbaikan, dan lainnya supaya laba bersihnya benar.'}</Empty>
          ) : (
            <Card>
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
                    <p className="text-lg font-semibold tabular-nums">{formatRupiah(e.amount)}</p>
                    <div className="flex gap-1">
                      <ExpenseDialog expense={e} />
                      <DeleteExpense expense={e} />
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      <Pagination page={page} pages={Math.ceil(meta.total / meta.per_page)} onChange={(hal) => go({ hal: String(hal) })} />
      </Refreshing>
    </div>
  )
}

function DeleteExpense({ expense }: { expense: Expense }) {
  const remove = useRemove('Pengeluaran sudah dihapus')
  return (
    <ConfirmButton
      label="Hapus"
      title={`Hapus ${expense.category} ${formatRupiah(expense.amount)}?`}
      text="Catatan ini hilang permanen, dan laporan bulannya ikut berubah."
      action="Hapus pengeluaran"
      pending={remove.isPending}
      error={remove.error}
      onConfirm={(close) => remove.mutate(`/admin/expenses/${expense.id}`, { onSuccess: close })}
    />
  )
}
