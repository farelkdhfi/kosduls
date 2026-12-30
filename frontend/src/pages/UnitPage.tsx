import { ArrowLeft, Check } from 'lucide-react'
import { lazy, Suspense, useMemo } from 'react'
import { Link, useParams } from 'react-router'
import { Gallery } from '../components/Gallery'
import { ButtonLink } from '../components/ButtonLink'
import { InquiryDialog } from '../components/InquiryDialog'
import { ActionButton, Notice } from '../components/Notice'
import { PageTitle } from '../components/PageTitle'
import { StatusBadge } from '../components/StatusBadge'
import { UnitArt } from '../components/UnitArt'
import { ApiError } from '../lib/api'
import { formatRupiah, policyLabel, useSite, useUnit, type UnitDetail } from '../lib/catalog'
import { whatsAppLink } from '../lib/site'

const UnitMap = lazy(() => import('../components/UnitMap'))

export function UnitPage() {
  const { slug = '' } = useParams()
  const { data: unit, error, refetch } = useUnit(slug)

  return (
    <div className="shell pt-6 md:pt-8">
      <Link to="/cari" className="inline-flex items-center gap-2 rounded py-2 text-sm font-semibold text-muted transition-colors hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Semua hunian
      </Link>
      <div className="mt-4">
        {unit ? (
          <Detail unit={unit} />
        ) : error instanceof ApiError && error.status === 404 ? (
          <>
            <PageTitle title="Hunian tidak ditemukan">{error.message}</PageTitle>
            <div className="mt-8">
              <ButtonLink to="/cari">Cari hunian lain</ButtonLink>
            </div>
          </>
        ) : error ? (
          <>
            <PageTitle title="Detail hunian" />
            <div className="mt-8">
              <Notice title="Detailnya gagal dimuat" text={error.message}>
                <ActionButton onClick={() => void refetch()}>Coba lagi</ActionButton>
              </Notice>
            </div>
          </>
        ) : (
          <div role="status" aria-label="Memuat detail" className="h-[26rem] animate-pulse rounded-stage bg-surface motion-reduce:animate-none" />
        )}
      </div>
    </div>
  )
}

function Detail({ unit }: { unit: UnitDetail }) {
  const { property } = unit
  const mapUnits = useMemo(() => [unit], [unit])
  const hasLocation = property.latitude !== null && property.longitude !== null

  return (
    <>
      {unit.photos.length > 0 ? (
        <Gallery photos={unit.photos} />
      ) : (
        <UnitArt unit={unit} className="h-64 w-full rounded-stage sm:h-96 lg:h-[28rem]" />
      )}

      <div className="mt-8 grid items-start gap-10 lg:mt-12 lg:grid-cols-[1fr_22rem] lg:gap-x-16 lg:gap-y-12">
        <div>
          <PageTitle title={`${unit.name}, ${property.name}`} />
          <p className="mt-3 text-muted">
            {unit.category && `${unit.category}. `}
            {policyLabel[property.occupant_policy]} di {property.city}
            {unit.size_m2 !== null && `, luas ${unit.size_m2} m²`}
          </p>
          {unit.description && <p className="mt-6 max-w-[65ch] text-lg leading-relaxed">{unit.description}</p>}
          {property.description && <p className="mt-3 max-w-[65ch] leading-relaxed text-muted">{property.description}</p>}
        </div>

        <PriceCard unit={unit} />

        <div className="grid gap-12">
          {unit.facilities.length > 0 && (
            <section>
              <h2 className="text-2xl font-medium tracking-tight">Fasilitas</h2>
              <ul className="mt-5 grid gap-x-8 gap-y-3 sm:grid-cols-2">
                {unit.facilities.map((f) => (
                  <li key={f.slug} className="flex items-center gap-3">
                    <Check className="size-5 text-sky-deep" aria-hidden="true" />
                    {f.name}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {property.rules.length > 0 && (
            <section>
              <h2 className="text-2xl font-medium tracking-tight">Peraturan</h2>
              <ul className="mt-5 grid list-disc gap-3 pl-5 marker:text-muted">
                {property.rules.map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h2 className="text-2xl font-medium tracking-tight">Lokasi</h2>
            <p className="mt-3 leading-relaxed text-muted">
              {property.address}, {property.city}
            </p>
            {hasLocation && (
              <>
                <Suspense fallback={<div className="mt-5 h-80 rounded-card bg-surface" />}>
                  <UnitMap units={mapUnits} className="mt-5 h-80 rounded-card" />
                </Suspense>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${property.latitude},${property.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-block rounded py-1 font-semibold underline underline-offset-4"
                >
                  Buka di Google Maps
                </a>
              </>
            )}
          </section>
        </div>
      </div>
    </>
  )
}

function PriceCard({ unit }: { unit: UnitDetail }) {
  const { data: site } = useSite()
  const chat = whatsAppLink(`Halo, saya melihat ${unit.name} di ${unit.property.name} lewat Kosduls. Apakah masih kosong?`, site?.whatsapp)

  return (
    <aside aria-label="Harga dan ketersediaan" className="rounded-card bg-surface p-6 lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
      <StatusBadge status={unit.status} />
      <p className="mt-4 text-3xl font-semibold tracking-tight">{formatRupiah(unit.monthly_price)}</p>
      <p className="mt-1 text-muted">per bulan</p>
      {unit.status === 'tersedia' ? (
        <div className="mt-6 grid gap-3">
          <InquiryDialog unit={unit} />
          {chat && (
            <a
              href={chat}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-12 items-center justify-center rounded-control border border-line bg-white px-5 font-semibold transition-colors hover:border-ink"
            >
              Tanya lewat WhatsApp
            </a>
          )}
        </div>
      ) : (
        <div className="mt-6">
          <p className="mb-4 text-sm leading-relaxed text-muted">
            {unit.status === 'terisi' ? 'Hunian ini sedang ditempati.' : 'Hunian ini belum bisa ditempati.'}
          </p>
          <ButtonLink to={`/cari?tipe=${unit.property.type}&tersedia=ya`}>Lihat yang masih kosong</ButtonLink>
        </div>
      )}
    </aside>
  )
}
