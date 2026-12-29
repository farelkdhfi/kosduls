import { ButtonLink } from '../components/ButtonLink'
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

export function CrashPage() {
  return (
    <main className="shell pt-16">
      <PageTitle title="Halaman gagal ditampilkan">Muat ulang halaman ini. Kalau masih gagal, kembali ke beranda.</PageTitle>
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
