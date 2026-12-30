import { useState } from 'react'
import { AdminState, Card } from '../../components/AdminState'
import { EditForm } from '../../components/EditForm'
import { MoneyField, SelectField, TextField } from '../../components/form'
import { PageTitle } from '../../components/PageTitle'
import { fieldErrors } from '../../lib/api'
import { readNumber } from '../../lib/numbers'
import { useSaveSettings, useSettings, type Settings } from '../../lib/tenancy'

export function SettingsPage() {
  const { data, error, refetch } = useSettings()
  if (!data) return <AdminState title="Pengaturan" error={error} shape="form" onRetry={() => void refetch()} />
  return <SettingsForm settings={data} />
}

function SettingsForm({ settings }: { settings: Settings }) {
  const save = useSaveSettings()
  const [dueDay, setDueDay] = useState(settings.default_due_day)
  const errors = fieldErrors(save.error)

  function submit(form: FormData, saved: () => void) {
    const text = (key: string) => String(form.get(key)).trim()
    save.mutate(
      {
        whatsapp: text('whatsapp'),
        default_due_day: dueDay,
        default_deposit: readNumber(form.get('default_deposit')) ?? 0,
        invoice_lead_days: Number(form.get('invoice_lead_days')),
        bank_name: text('bank_name'),
        bank_account_number: text('bank_account_number'),
        bank_account_name: text('bank_account_name'),
      },
      { onSuccess: saved },
    )
  }

  return (
    <div className="max-w-2xl">
      <PageTitle title="Pengaturan" />
      <div className="mt-8">
        <EditForm action="Simpan pengaturan" pending={save.isPending} error={save.error} extra={dueDay} onSave={submit}>
          <Card>
            <h2 className="mb-6 text-xl font-semibold">Kontak</h2>
            <TextField
              label="Nomor WhatsApp pemilik"
              name="whatsapp"
              type="tel"
              autoComplete="tel"
              defaultValue={settings.whatsapp && `+${settings.whatsapp}`}
              hint="Tampil di halaman setiap hunian. Kosongkan kalau tidak mau ditampilkan."
              error={errors.whatsapp}
            />
          </Card>
          <Card>
            <h2 className="text-xl font-semibold">Rekening untuk transfer</h2>
            <p className="mt-1 mb-6 text-sm leading-relaxed text-muted">Terlihat oleh penyewa yang sudah masuk dan ikut di pesan pengingat. Periksa lagi angkanya sebelum menyimpan.</p>
            <div className="grid gap-6">
              <TextField label="Nama bank" name="bank_name" defaultValue={settings.bank_name} maxLength={60} autoComplete="off" error={errors.bank_name} />
              <TextField
                label="Nomor rekening"
                name="bank_account_number"
                inputMode="numeric"
                defaultValue={settings.bank_account_number}
                autoComplete="off"
                error={errors.bank_account_number}
              />
              <TextField label="Atas nama" name="bank_account_name" defaultValue={settings.bank_account_name} maxLength={100} autoComplete="off" error={errors.bank_account_name} />
            </div>
          </Card>
          <Card>
            <h2 className="mb-6 text-xl font-semibold">Aturan tagihan</h2>
            <div className="grid gap-6">
              <SelectField label="Tagihan muncul" name="invoice_lead_days" defaultValue={settings.invoice_lead_days} error={errors.invoice_lead_days}>
                {[0, 1, 3, 5, 7, 10, 14, 21, 28].map((n) => (
                  <option key={n} value={n}>
                    {n === 0 ? 'Tepat di hari jatuh tempo' : `${n} hari sebelum jatuh tempo`}
                  </option>
                ))}
              </SelectField>
              <SelectField
                label="Jatuh tempo sewa baru"
                value={dueDay ?? ''}
                onChange={(e) => setDueDay(e.target.value ? Number(e.target.value) : null)}
                hint="Masih bisa diubah untuk tiap penyewa. Di bulan yang lebih pendek, dipakai hari terakhirnya."
                error={errors.default_due_day}
              >
                <option value="">Ikut tanggal masuk penyewa</option>
                {Array.from({ length: 31 }, (_, i) => (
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
            </div>
          </Card>
        </EditForm>
      </div>
    </div>
  )
}
