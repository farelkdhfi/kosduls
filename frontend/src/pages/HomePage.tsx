import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import { ButtonLink } from '../components/ButtonLink'
import { Faq } from '../components/Faq'
import { SiteImage } from '../components/SiteImage'
import { UnitGrid } from '../components/UnitCard'
import { useUnits, type SiteSlot } from '../lib/catalog'
import { faqItems } from '../lib/faq'

const choices: { to: string; title: string; text: string; slot: SiteSlot }[] = [
  { to: '/cari?tipe=kos', title: 'Kamar kos', text: 'Sewa per kamar', slot: 'kos' },
  { to: '/cari?tipe=kontrakan', title: 'Rumah kontrakan', text: 'Sewa satu rumah', slot: 'kontrakan' },
]

const steps = [
  { title: 'Pilih tempatnya', text: 'Bandingkan harga, fasilitas, dan lokasi. Kamar yang sudah terisi diberi tanda.' },
  { title: 'Ajukan survei', text: 'Pilih tanggal datang. Pemilik menghubungi kamu lewat WhatsApp.' },
  { title: 'Mulai tinggal', text: 'Kamu mendapat akun untuk melihat tagihan, mengirim bukti bayar, dan melapor kalau ada yang rusak.' },
]

export function HomePage() {
  return (
    <>
      <title>Kosduls | Cari kos dan kontrakan</title>

      <section className="shell grid gap-10 pt-4 md:pt-6 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <div className="flex flex-col justify-center">
          <h1 className="text-[2.6rem] leading-[1.08] font-medium tracking-[-0.035em] md:text-6xl">
            Cari kos atau kontrakan, langsung ke pemiliknya
          </h1>
          <p className="mt-6 max-w-[46ch] text-lg leading-relaxed text-muted">
            Lihat harga dan fasilitasnya di sini, lalu datang survei sebelum memutuskan.
          </p>
          <div className="mt-10 grid gap-3 sm:grid-cols-2">
            {choices.map(({ to, title, text, slot }) => (
              <Link key={to} to={to} className="group overflow-hidden rounded-card bg-surface">
                <SiteImage slot={slot} className="aspect-[8/5] w-full" />
                <span className="flex items-center justify-between gap-3 p-4">
                  <span>
                    <span className="block font-semibold">{title}</span>
                    <span className="text-sm text-muted">{text}</span>
                  </span>
                  <span className="grid h-10 w-14 shrink-0 place-items-center rounded-control bg-ink text-white transition-colors group-hover:bg-sky-deep">
                    <ArrowRight className="size-5" aria-hidden="true" />
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </div>
        <SiteImage slot="utama" className="aspect-[4/5] w-full rounded-stage sm:aspect-auto sm:h-[28rem] lg:aspect-[4/5] lg:h-auto lg:self-center" />
      </section>

      <AvailableUnits />

      <section className="shell mt-24 md:mt-32">
        <h2 className="text-3xl font-medium tracking-tight md:text-4xl">Dari mencari sampai tinggal</h2>
        <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-10">
          {steps.map((step, i) => (
            <li key={step.title} className="border-t-2 border-ink pt-5">
              <h3 className="text-lg font-semibold">
                {i + 1}. {step.title}
              </h3>
              <p className="mt-2 leading-relaxed text-muted">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="shell mt-24 grid gap-8 md:mt-32 lg:grid-cols-[1fr_1.6fr] lg:gap-16">
        <div>
          <h2 className="text-3xl font-medium tracking-tight md:text-4xl">Yang sering ditanyakan</h2>
          <div className="mt-6">
            <ButtonLink to="/tanya-jawab" variant="quiet">
              Lihat semua jawaban
            </ButtonLink>
          </div>
        </div>
        <Faq items={faqItems.slice(0, 3)} />
      </section>

      <section className="shell mt-24 md:mt-32">
        <div className="flex flex-col items-start gap-6 rounded-stage bg-ink p-8 text-white md:flex-row md:items-center md:justify-between md:p-12">
          <div>
            <h2 className="text-2xl font-medium tracking-tight md:text-3xl">Sudah tinggal di sini?</h2>
            <p className="mt-2 text-white/75">Masuk untuk melihat tagihan dan mengirim bukti bayar.</p>
          </div>
          <ButtonLink to="/masuk" variant="light">
            Masuk
          </ButtonLink>
        </div>
      </section>
    </>
  )
}

/** Bagian ini hilang kalau datanya kosong atau gagal dimuat. Beranda tetap bisa dipakai. */
function AvailableUnits() {
  const { data } = useUnits('available=true&per_page=3')
  if (!data?.data.length) return null

  return (
    <section className="shell mt-24 md:mt-32">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-3xl font-medium tracking-tight md:text-4xl">Masih kosong saat ini</h2>
        <ButtonLink to="/cari?tersedia=ya" variant="quiet">
          Lihat semua yang kosong
        </ButtonLink>
      </div>
      <div className="mt-10">
        <UnitGrid units={data.data} />
      </div>
    </section>
  )
}
