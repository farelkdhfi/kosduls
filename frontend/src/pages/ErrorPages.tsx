import { ButtonLink } from '../components/ButtonLink'
import { Logo } from '../components/Logo'
import { PageTitle } from '../components/PageTitle'

export function NotFoundPage() {
  return (
    <div className="shell pt-16">
      <PageTitle title="Halaman tidak ditemukan">Alamatnya mungkin salah ketik atau halamannya sudah dipindah.</PageTitle>
      <div className="mt-8">
        <ButtonLink to="/">Kembali ke beranda</ButtonLink>
      </div>
    </div>
  )
}

/** Tampil sebentar saat halaman pertama masih diunduh. */
export function LoadingPage() {
  return (
    <main className="shell pt-6">
      <Logo />
      <p role="status" className="mt-10 text-muted">
        Memuat...
      </p>
    </main>
  )
}

export function CrashPage() {
  return (
    <main className="shell pt-16">
      <PageTitle title="Halaman gagal ditampilkan">Periksa koneksi internet, lalu muat ulang halaman ini.</PageTitle>
      <button
        type="button"
        onClick={() => location.reload()}
        className="mt-8 min-h-11 rounded-control bg-ink px-5 text-sm font-semibold text-white"
      >
        Muat ulang
      </button>
    </main>
  )
}
