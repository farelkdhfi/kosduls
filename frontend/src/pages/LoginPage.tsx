import { Navigate, useSearchParams } from 'react-router'
import { FormError, PasswordField, SubmitButton, TextField } from '../components/form'
import { KosIllustration } from '../components/illustrations'
import { PageTitle } from '../components/PageTitle'
import { fieldErrors } from '../lib/api'
import { afterLogin, useLogin, useMe } from '../lib/auth'

export function LoginPage() {
  const [params] = useSearchParams()
  const me = useMe()
  const login = useLogin()
  const errors = fieldErrors(login.error)

  // Berlaku juga setelah login berhasil, karena useLogin mengisi data `me`.
  if (me.data) return <Navigate to={afterLogin(me.data, params.get('lanjut'))} replace />

  return (
    <div className="shell grid gap-12 pt-10 lg:grid-cols-2 lg:items-center lg:gap-16 lg:pt-6">
      <div className="mx-auto w-full max-w-md">
        <PageTitle title="Masuk">Untuk pemilik dan penyewa yang sudah punya akun.</PageTitle>
        <form
          noValidate
          className="mt-8 grid gap-6"
          onSubmit={(e) => {
            e.preventDefault()
            const form = new FormData(e.currentTarget)
            login.mutate({ email: String(form.get('email')), password: String(form.get('password')) })
          }}
        >
          <FormError error={login.error} />
          <TextField label="Email" name="email" type="email" autoComplete="username" error={errors.email} />
          <PasswordField label="Password" name="password" autoComplete="current-password" error={errors.password} />
          <SubmitButton pending={login.isPending}>Masuk</SubmitButton>
        </form>
        <p className="mt-6 text-sm leading-relaxed text-muted">Lupa password atau belum punya akun? Hubungi pemilik kos.</p>
      </div>
      <KosIllustration className="hidden h-[34rem] w-full rounded-stage lg:block" />
    </div>
  )
}
