import { Link, useLocation } from 'react-router'
import { BackLink, Card } from '../../components/AdminState'
import { FormError, SavedNote, SubmitButton, TextField } from '../../components/form'
import { NewPassword } from '../../components/NewPassword'
import { PageTitle } from '../../components/PageTitle'
import { fieldErrors } from '../../lib/api'
import { useAddTenant } from '../../lib/tenancy'

/** Isi awal saat halaman dibuka dari tombol "Jadikan penyewa" di permintaan. */
type Prefill = { name?: string; phone?: string; unitId?: number } | null

export function NewTenantPage() {
  const prefill = useLocation().state as Prefill
  const add = useAddTenant()
  const errors = fieldErrors(add.error)

  return (
    <div className="max-w-2xl">
      <BackLink to="/admin/penyewa">Penyewa</BackLink>
      <PageTitle title="Tambah penyewa">{add.isSuccess ? undefined : 'Dengan email, penyewa mendapat akun untuk melihat tagihan dan mengirim bukti bayar. Tanpa email, penyewa cukup kamu catat.'}</PageTitle>
      <div className="mt-8">
        {add.isSuccess ? (
          <div className="grid gap-6">
            {add.data.temporary_password ? (
              <NewPassword {...add.variables} phone={add.variables.phone.replace(/\D/g, '').replace(/^0/, '62')} password={add.data.temporary_password} />
            ) : (
              <SavedNote>{add.variables.name} sudah dicatat tanpa akun. Akunnya bisa dibuatkan kapan saja dengan mengisi email.</SavedNote>
            )}
            <Link
              to={`/admin/penyewa/${add.data.id}`}
              state={{ unitId: prefill?.unitId }}
              className="flex min-h-12 items-center justify-center rounded-control bg-ink px-6 font-semibold text-white transition-colors hover:bg-ink/85"
            >
              Lanjut pilih huniannya
            </Link>
          </div>
        ) : (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              const form = new FormData(e.currentTarget)
              const text = (key: string) => String(form.get(key)).trim()
              add.mutate({ name: text('name'), email: text('email'), phone: text('phone') })
            }}
          >
            <Card>
              <div className="grid gap-7">
                <TextField label="Nama" name="name" defaultValue={prefill?.name} maxLength={100} autoComplete="off" error={errors.name} />
                <TextField label="Nomor WhatsApp (boleh kosong)" name="phone" type="tel" defaultValue={prefill?.phone} autoComplete="off" error={errors.phone} />
                <TextField label="Email (boleh kosong)" name="email" type="email" autoComplete="off" hint="Dipakai penyewa untuk masuk. Kosongkan kalau tidak perlu akun." error={errors.email} />
                <FormError error={add.error} />
                <SubmitButton pending={add.isPending}>Tambah penyewa</SubmitButton>
              </div>
            </Card>
          </form>
        )}
      </div>
    </div>
  )
}
