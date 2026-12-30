import { useLocation, useParams } from 'react-router'
import { AdminState, BackLink, Card } from '../../components/AdminState'
import { AddInvoiceDialog } from '../../components/BillingDialogs'
import { ConfirmButton } from '../../components/ConfirmButton'
import { CheckField, FormError, SavedNote, SubmitButton, TextField } from '../../components/form'
import { ActiveLease, StartLease } from '../../components/LeaseForms'
import { NewPassword } from '../../components/NewPassword'
import { PageTitle } from '../../components/PageTitle'
import { fieldErrors } from '../../lib/api'
import { formatRupiah } from '../../lib/catalog'
import { formatDate } from '../../lib/dates'
import { useResetPassword, useSaveTenant, useTenant, type Tenant } from '../../lib/tenancy'

export function TenantPage() {
  const { tenantId = '' } = useParams()
  const { data, error, refetch } = useTenant(tenantId)
  if (!data) {
    return (
      <>
        <BackLink to="/admin/penyewa">Penyewa</BackLink>
        <AdminState title="Penyewa" error={error} onRetry={() => void refetch()} />
      </>
    )
  }
  return <TenantDetail key={data.id} tenant={data} />
}

function accountNote(tenant: Tenant) {
  if (!tenant.is_active) return 'Akun ini nonaktif, jadi tidak bisa dipakai masuk.'
  if (!tenant.email) return 'Dicatat tanpa akun.'
  return tenant.has_logged_in ? undefined : 'Belum pernah masuk ke akunnya.'
}

function TenantDetail({ tenant }: { tenant: Tenant }) {
  const suggestedUnit = (useLocation().state as { unitId?: number } | null)?.unitId
  const active = tenant.leases.filter((l) => l.is_active)
  const past = tenant.leases.filter((l) => !l.is_active)

  return (
    <div className="max-w-3xl">
      <BackLink to="/admin/penyewa">Penyewa</BackLink>
      <PageTitle title={tenant.name}>
        {accountNote(tenant)}
      </PageTitle>
      <div className="mt-8 grid gap-6">
        {active.map((lease) => (
          <Card key={lease.id}>
            <ActiveLease lease={lease} />
          </Card>
        ))}
        {active.length === 0 && tenant.is_active && (
          <Card>
            <h2 className="mb-6 text-xl font-semibold">Mulai sewa</h2>
            <StartLease tenantId={tenant.id} unitId={suggestedUnit} />
          </Card>
        )}
        {active.length > 0 && tenant.is_active && (
          <details className="rounded-card bg-white p-6 md:p-8">
            <summary className="cursor-pointer font-semibold">Tambah hunian lain untuk penyewa ini</summary>
            <div className="mt-6">
              <StartLease tenantId={tenant.id} />
            </div>
          </details>
        )}
        {past.length > 0 && (
          <Card>
            <h2 className="text-xl font-semibold">Riwayat sewa</h2>
            <ul className="mt-4 divide-y divide-line">
              {past.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium">
                      {l.unit_name}, {l.property_name}
                    </p>
                    <p className="text-sm text-muted">
                      {formatDate(l.start_date)} sampai {l.end_date && formatDate(l.end_date)}, {l.monthly_rent > 0 ? `${formatRupiah(l.monthly_rent)} per bulan` : 'gratis'}
                    </p>
                  </div>
                  <AddInvoiceDialog leaseId={l.id} />
                </li>
              ))}
            </ul>
          </Card>
        )}
        <Profile tenant={tenant} />
        {tenant.email && <ResetPassword tenant={tenant} />}
      </div>
    </div>
  )
}

function Profile({ tenant }: { tenant: Tenant }) {
  const save = useSaveTenant(tenant.id)
  const errors = fieldErrors(save.error)
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        const text = (key: string) => String(form.get(key)).trim()
        save.mutate({ name: text('name'), email: text('email'), phone: text('phone'), is_active: tenant.email ? form.has('is_active') : true })
      }}
    >
      <Card>
        <div className="grid gap-6">
          <h2 className="text-xl font-semibold">Data penyewa</h2>
          <TextField label="Nama" name="name" defaultValue={tenant.name} maxLength={100} autoComplete="off" error={errors.name} />
          <TextField label="Nomor WhatsApp (boleh kosong)" name="phone" type="tel" defaultValue={tenant.phone && `+${tenant.phone}`} autoComplete="off" error={errors.phone} />
          <TextField label="Email (boleh kosong)" name="email" type="email" defaultValue={tenant.email} autoComplete="off" hint={tenant.email ? 'Kalau dikosongkan, penyewa tidak bisa masuk lagi.' : 'Isi lalu simpan untuk membuatkan akun.'} error={errors.email} />
          {tenant.email && (
            <CheckField label="Akun aktif" name="is_active" defaultChecked={tenant.is_active} hint="Kalau dimatikan, penyewa langsung keluar dari semua perangkat." />
          )}
          {save.isSuccess && <SavedNote>Data penyewa sudah disimpan.</SavedNote>}
          <FormError error={save.error} />
          <SubmitButton pending={save.isPending}>Simpan data</SubmitButton>
        </div>
      </Card>
    </form>
  )
}

function ResetPassword({ tenant }: { tenant: Tenant }) {
  const reset = useResetPassword(tenant.id)
  if (reset.data) return <NewPassword name={tenant.name} email={tenant.email} phone={tenant.phone} password={reset.data.temporary_password} />
  return (
    <div>
      <ConfirmButton
        label={tenant.has_logged_in ? 'Buat password awal baru' : 'Buat password awal'}
        title={`Buat password awal untuk ${tenant.name}?`}
        text="Password lama langsung tidak berlaku, dan penyewa keluar dari semua perangkat. Kamu akan mendapat password awal untuk dikirim."
        action="Buat password"
        pending={reset.isPending}
        error={reset.error}
        onConfirm={() => reset.mutate()}
      />
    </div>
  )
}
