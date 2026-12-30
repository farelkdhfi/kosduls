import { Check, MessageCircle } from 'lucide-react'
import { useLocation, useParams } from 'react-router'
import { AdminState, BackLink, Card, LoadFailed } from '../../components/AdminState'
import { AddInvoiceDialog } from '../../components/BillingDialogs'
import { OutLink } from '../../components/ButtonLink'
import { ConfirmButton } from '../../components/ConfirmButton'
import { DialogActions, DialogButton } from '../../components/DialogButton'
import { CheckField, FormError, TextField } from '../../components/form'
import { InvoiceRow } from '../../components/InvoiceRow'
import { EditLeaseDialog, EndLeaseDialog, StartLease } from '../../components/LeaseForms'
import { Skeleton } from '../../components/Loading'
import { NewPassword } from '../../components/NewPassword'
import { PageTitle } from '../../components/PageTitle'
import { fieldErrors } from '../../lib/api'
import { useOpenInvoices } from '../../lib/billing'
import { formatRupiah } from '../../lib/catalog'
import { formatDate } from '../../lib/dates'
import { whatsAppLink } from '../../lib/site'
import { useResetPassword, useSaveTenant, useTenant, type Lease, type Tenant } from '../../lib/tenancy'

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

function TenantDetail({ tenant }: { tenant: Tenant }) {
  const suggestedUnit = (useLocation().state as { unitId?: number } | null)?.unitId
  const active = tenant.leases.filter((l) => l.is_active)
  const past = tenant.leases.filter((l) => !l.is_active)
  const chat = whatsAppLink(`Halo ${tenant.name}, `, tenant.phone)

  return (
    <div className="max-w-4xl">
      <BackLink to="/admin/penyewa">Penyewa</BackLink>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageTitle title={tenant.name}>{active.length > 0 ? active.map((l) => `${l.unit_name}, ${l.property_name}`).join('. ') : 'Tidak sedang menyewa.'}</PageTitle>
        {chat && (
          <OutLink href={chat} variant="light" newTab>
            <MessageCircle className="size-4" aria-hidden="true" />
            Kirim WhatsApp
          </OutLink>
        )}
      </div>
      <div className="mt-8 grid gap-6">
        {active.map((lease) => (
          <LeaseCard key={lease.id} lease={lease} />
        ))}
        {tenant.leases.length > 0 && <Unpaid tenant={tenant} />}
        {active.length === 0 && tenant.is_active && (
          <Card>
            <h2 className="mb-6 text-xl font-semibold">Mulai sewa</h2>
            <StartLease tenantId={tenant.id} unitId={suggestedUnit} />
          </Card>
        )}
        <Profile tenant={tenant} />
        {past.length > 0 && <PastLeases leases={past} />}
        {active.length > 0 && tenant.is_active && (
          <details className="rounded-card bg-white p-5 sm:p-6 md:px-8">
            <summary className="cursor-pointer rounded py-1 font-semibold">Menyewa tempat lain juga</summary>
            <div className="mt-6">
              <StartLease tenantId={tenant.id} />
            </div>
          </details>
        )}
      </div>
    </div>
  )
}

function Unpaid({ tenant }: { tenant: Tenant }) {
  const { data, error, refetch } = useOpenInvoices({ q: tenant.name })
  // Pencarian berdasarkan nama bisa memuat orang lain yang namanya mirip.
  const mine = data?.filter((v) => v.tenant_id === tenant.id)
  return (
    <section>
      <h2 className="mb-3 text-xl font-semibold">Belum lunas</h2>
      {error ? (
        <LoadFailed error={error} onRetry={() => void refetch()} />
      ) : !mine ? (
        <Skeleton rows={1} />
      ) : mine.length === 0 ? (
        <p className="flex items-center gap-3 rounded-card bg-white p-5 sm:px-6">
          <Check className="size-6 shrink-0 text-sky-deep" aria-hidden="true" />
          Tidak ada tagihan yang belum dibayar.
        </p>
      ) : (
        <div className="grid gap-3">
          {mine.map((invoice) => (
            <InvoiceRow key={invoice.id} invoice={invoice} showTenant={false} />
          ))}
        </div>
      )}
    </section>
  )
}

function Facts({ items }: { items: [label: string, value: string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-sm text-muted">{label}</dt>
          <dd className="mt-1 font-semibold break-words">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function LeaseCard({ lease }: { lease: Lease }) {
  const free = lease.monthly_rent === 0
  return (
    <Card>
      <h2 className="mb-5 text-xl font-semibold">Sewa {lease.unit_name}</h2>
      <Facts
        items={[
          ['Sewa per bulan', free ? 'Gratis' : formatRupiah(lease.monthly_rent)],
          ['Jatuh tempo', free ? '-' : `Tanggal ${lease.due_day}`],
          ['Masuk', formatDate(lease.start_date)],
          ['Deposit', lease.deposit > 0 ? formatRupiah(lease.deposit) : '-'],
        ]}
      />
      <div className="mt-6 flex flex-wrap gap-2">
        <EditLeaseDialog lease={lease} />
        <AddInvoiceDialog leaseId={lease.id} />
        <EndLeaseDialog lease={lease} />
      </div>
    </Card>
  )
}

function accountState(tenant: Tenant) {
  if (!tenant.email) return 'Belum punya'
  if (!tenant.is_active) return 'Dinonaktifkan'
  return tenant.has_logged_in ? 'Aktif' : 'Belum pernah masuk'
}

function Profile({ tenant }: { tenant: Tenant }) {
  const reset = useResetPassword(tenant.id)
  return (
    <Card>
      <h2 className="mb-5 text-xl font-semibold">Data penyewa</h2>
      <Facts
        items={[
          ['WhatsApp', tenant.phone ? `+${tenant.phone}` : 'Belum diisi'],
          ['Email', tenant.email || 'Belum diisi'],
          ['Akun', accountState(tenant)],
        ]}
      />
      <div className="mt-6 flex flex-wrap gap-2">
        <DialogButton label="Ubah data" title="Ubah data penyewa">
          {(close) => <ProfileForm tenant={tenant} close={close} />}
        </DialogButton>
        {tenant.email && !reset.data && (
          <ConfirmButton
            label={tenant.has_logged_in ? 'Buat password awal baru' : 'Buat password awal'}
            title={`Buat password awal untuk ${tenant.name}?`}
            text="Password lama langsung tidak berlaku, dan penyewa keluar dari semua perangkat. Kamu akan mendapat password awal untuk dikirim."
            action="Buat password"
            look="quiet"
            pending={reset.isPending}
            error={reset.error}
            onConfirm={(close) => reset.mutate(undefined, { onSuccess: close })}
          />
        )}
      </div>
      {reset.data && (
        <div className="mt-6">
          <NewPassword name={tenant.name} email={tenant.email} phone={tenant.phone} password={reset.data.temporary_password} />
        </div>
      )}
      {!tenant.email && <p className="mt-5 text-sm leading-relaxed text-muted">Supaya penyewa bisa mengirim bukti transfer sendiri, isi emailnya di Ubah data, lalu buat password awalnya.</p>}
    </Card>
  )
}

function ProfileForm({ tenant, close }: { tenant: Tenant; close: () => void }) {
  const save = useSaveTenant(tenant.id)
  const errors = fieldErrors(save.error)
  return (
    <form
      noValidate
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        const text = (key: string) => String(form.get(key)).trim()
        save.mutate({ name: text('name'), email: text('email'), phone: text('phone'), is_active: tenant.email ? form.has('is_active') : true }, { onSuccess: close })
      }}
    >
      <TextField label="Nama" name="name" defaultValue={tenant.name} maxLength={100} autoComplete="off" error={errors.name} />
      <TextField label="Nomor WhatsApp (boleh kosong)" name="phone" type="tel" defaultValue={tenant.phone && `+${tenant.phone}`} autoComplete="off" error={errors.phone} />
      <TextField label="Email (boleh kosong)" name="email" type="email" defaultValue={tenant.email} autoComplete="off" hint={tenant.email ? 'Kalau dikosongkan, penyewa tidak bisa masuk lagi.' : 'Isi kalau penyewa perlu akun.'} error={errors.email} />
      {tenant.email && <CheckField label="Akun aktif" name="is_active" defaultChecked={tenant.is_active} hint="Kalau dimatikan, penyewa langsung keluar dari semua perangkat." />}
      <FormError error={save.error} />
      <DialogActions close={close} pending={save.isPending} action="Simpan" />
    </form>
  )
}

function PastLeases({ leases }: { leases: Lease[] }) {
  return (
    <Card>
      <h2 className="text-xl font-semibold">Riwayat sewa</h2>
      <ul className="mt-2 -mb-3 divide-y divide-line">
        {leases.map((l) => (
          <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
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
  )
}
