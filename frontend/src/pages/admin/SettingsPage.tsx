import { useState } from 'react'
import { AdminState, Card } from '../../components/AdminState'
import { FormError, MoneyField, SavedNote, SelectField, SubmitButton, TextField } from '../../components/form'
import { PageTitle } from '../../components/PageTitle'
import { fieldErrors } from '../../lib/api'
import { readNumber } from '../../lib/numbers'
import { useSaveSettings, useSettings, type Settings } from '../../lib/tenancy'

export function SettingsPage() {
  const { data, error, refetch } = useSettings()
  if (!data) return <AdminState title="Pengaturan" error={error} onRetry={() => void refetch()} />
  return <SettingsForm settings={data} />
}

function SettingsForm({ settings }: { settings: Settings }) {
  const save = useSaveSettings()
  const [dueDay, setDueDay] = useState(settings.default_due_day)
  const errors = fieldErrors(save.error)

  return (
    <div className="max-w-2xl">
      <PageTitle title="Pengaturan" />
      <form
        noValidate
        className="mt-8"
        onSubmit={(e) => {
          e.preventDefault()
          const form = new FormData(e.currentTarget)
          save.mutate({ whatsapp: String(form.get('whatsapp')).trim(), default_due_day: dueDay, default_deposit: readNumber(form.get('default_deposit')) ?? 0 })
        }}
      >
        <Card>
          <div className="grid gap-7">
            <TextField
              label="Nomor WhatsApp pemilik"
              name="whatsapp"
              type="tel"
              autoComplete="tel"
              defaultValue={settings.whatsapp && `+${settings.whatsapp}`}
              hint="Tampil di halaman setiap hunian. Kosongkan kalau tidak mau ditampilkan."
              error={errors.whatsapp}
            />
            <SelectField
              label="Jatuh tempo sewa baru"
              value={dueDay ?? ''}
              onChange={(e) => setDueDay(e.target.value ? Number(e.target.value) : null)}
              hint="Masih bisa diubah untuk tiap penyewa."
              error={errors.default_due_day}
            >
              <option value="">Ikut tanggal masuk penyewa</option>
              {Array.from({ length: 28 }, (_, i) => (
                <option key={i} value={i + 1}>
                  Tanggal {i + 1} untuk semua
                </option>
              ))}
            </SelectField>
            <MoneyField
              label="Deposit sewa baru (Rp)"
              name="default_deposit"
              defaultValue={settings.default_deposit}
              hint="Isi 0 kalau tanpa deposit. Masih bisa diubah untuk tiap penyewa."
              error={errors.default_deposit}
            />
            {save.isSuccess && <SavedNote>Pengaturan sudah disimpan.</SavedNote>}
            <FormError error={save.error} />
            <SubmitButton pending={save.isPending}>Simpan pengaturan</SubmitButton>
          </div>
        </Card>
      </form>
    </div>
  )
}
