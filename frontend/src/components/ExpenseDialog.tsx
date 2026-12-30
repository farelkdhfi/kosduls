import { useState } from 'react'
import { byName, useProperties } from '../lib/admin'
import { fieldErrors } from '../lib/api'
import { today } from '../lib/dates'
import { readNumber } from '../lib/numbers'
import { useSaveExpense, type Expense } from '../lib/reports'
import { ChoiceGroup } from './ChoiceGroup'
import { DialogActions, DialogButton, type Look } from './DialogButton'
import { FormError, MoneyField, SelectField, TextField } from './form'

const categories = ['Listrik', 'Air', 'Internet', 'Kebersihan', 'Perbaikan', 'Perlengkapan', 'Gaji', 'Pajak']
const other = 'Lainnya'
const options = [...categories, other].map((name) => ({ value: name, label: name }))

export function ExpenseDialog({ expense, look = 'quiet' }: { expense?: Expense; look?: Look }) {
  return (
    <DialogButton label={expense ? 'Ubah' : 'Catat pengeluaran'} title={expense ? 'Ubah pengeluaran' : 'Catat pengeluaran'} look={look}>
      {(close) => <ExpenseForm expense={expense} close={close} />}
    </DialogButton>
  )
}

function ExpenseForm({ expense, close }: { expense?: Expense; close: () => void }) {
  const save = useSaveExpense(expense?.id)
  const properties = useProperties()
  const known = expense && categories.includes(expense.category)
  const [category, setCategory] = useState(expense ? (known ? expense.category : other) : '')
  const errors = fieldErrors(save.error)

  return (
    <form
      noValidate
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        // "Lainnya" tanpa penjelasan tetap boleh, karena keterangannya bisa ditulis di bawah.
        const custom = category === other ? String(form.get('custom')).trim() || other : category
        save.mutate(
          {
            category: custom,
            description: String(form.get('description')).trim(),
            amount: readNumber(form.get('amount')) ?? 0,
            spent_on: String(form.get('spent_on')),
            property_id: readNumber(form.get('property_id')),
          },
          { onSuccess: close },
        )
      }}
    >
      <div className="grid gap-4">
        <ChoiceGroup legend="Untuk apa" name="category" value={category} options={options} onChange={setCategory} />
        {category === other && <TextField label="Tulis sendiri" name="custom" maxLength={50} autoComplete="off" defaultValue={known || expense?.category === other ? '' : expense?.category} />}
        {errors.category && (
          <p role="alert" className="text-sm font-medium text-danger">
            {category ? errors.category : 'Pilih salah satu.'}
          </p>
        )}
      </div>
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
  )
}
