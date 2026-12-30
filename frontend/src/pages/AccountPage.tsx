import { useState } from 'react'
import { FormError, PasswordField, SubmitButton } from '../components/form'
import { PageTitle } from '../components/PageTitle'
import { fieldErrors } from '../lib/api'
import { useChangePassword, useMe } from '../lib/auth'

export function AccountPage() {
  const { data: user } = useMe()
  const change = useChangePassword()
  const [mismatch, setMismatch] = useState(false)
  const errors = fieldErrors(change.error)
  if (!user) return null

  return (
    <>
      <PageTitle title="Akun">
        {user.name}, {user.email}
      </PageTitle>
      <section className="mt-8 max-w-xl rounded-card bg-white p-6 md:p-8">
        <h2 className="text-xl font-semibold">Ganti password</h2>
        <p className="mt-2 leading-relaxed text-muted">
          {user.must_change_password
            ? 'Password kamu masih password awal dari pemilik. Buat password sendiri untuk melanjutkan.'
            : 'Setelah diganti, perangkat lain yang masih masuk akan dikeluarkan.'}
        </p>
        {change.isSuccess && !mismatch && (
          <p role="status" className="mt-6 rounded-control bg-sky-soft px-4 py-3 font-medium text-sky-deep">
            Password sudah diganti.
          </p>
        )}
        <form
          noValidate
          className="mt-6 grid gap-6"
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            const data = new FormData(form)
            const next = String(data.get('new'))
            const different = next !== data.get('repeat')
            setMismatch(different)
            if (different) return
            change.mutate({ current_password: String(data.get('current')), new_password: next }, { onSuccess: () => form.reset() })
          }}
        >
          <FormError error={change.error} />
          {/* Membantu pengelola password mengenali akun mana yang diganti. */}
          <input type="email" name="username" autoComplete="username" value={user.email} readOnly hidden />
          <PasswordField label="Password sekarang" name="current" autoComplete="current-password" error={errors.current_password} />
          <PasswordField label="Password baru" name="new" autoComplete="new-password" hint="Minimal 10 karakter." error={errors.new_password} />
          <PasswordField
            label="Ulangi password baru"
            name="repeat"
            autoComplete="new-password"
            onChange={() => setMismatch(false)}
            error={mismatch ? 'Belum sama dengan password baru.' : undefined}
          />
          <SubmitButton pending={change.isPending}>Ganti password</SubmitButton>
        </form>
      </section>
    </>
  )
}
