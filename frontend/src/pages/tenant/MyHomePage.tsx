import { AdminState, Card } from '../../components/AdminState'
import { ButtonLink } from '../../components/ButtonLink'
import { PageTitle } from '../../components/PageTitle'
import { useMe } from '../../lib/auth'
import { invoiceTitle, isOpen, useMyInvoices, usePaymentInfo } from '../../lib/billing'
import { formatRupiah } from '../../lib/catalog'
import { useMyLeases, type MyLease } from '../../lib/complaints'
import { formatDate } from '../../lib/dates'
import { whatsAppLink } from '../../lib/site'

export function MyHomePage() {
  const { data: user } = useMe()
  const { data: info } = usePaymentInfo()
  const { data, error, refetch } = useMyLeases()
  if (!data) return <AdminState title="Hunian saya" error={error} onRetry={() => void refetch()} />

  const chat = whatsAppLink(`Halo, saya ${user?.name}${data[0] ? `, penyewa ${data[0].unit_name} di ${data[0].property_name}` : ''}.`, info?.whatsapp)

  return (
    <div className="max-w-3xl">
      <PageTitle title="Hunian saya" />
      <div className="mt-8 grid gap-6">
        <NextInvoice />
        {data.length === 0 ? (
          <Card>
            <h2 className="text-xl font-semibold">Tidak ada sewa yang berjalan</h2>
            <p className="mt-2 leading-relaxed text-muted">Tagihan dan keluhan lama masih bisa dilihat di menu. Kalau ini keliru, hubungi pemilik.</p>
          </Card>
        ) : (
          data.map((lease) => <LeaseCard key={lease.id} lease={lease} />)
        )}
        <div className="flex flex-wrap gap-3">
          {data.length > 0 && <ButtonLink to="/penyewa/keluhan">Laporkan kerusakan</ButtonLink>}
          {chat && (
            <a href={chat} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-control bg-white px-5 text-sm font-semibold transition-colors hover:bg-line">
              Hubungi pemilik
            </a>
          )}
        </div>
      </div>
    </div>
  )
}

/** Tagihan yang paling mendesak: yang belum dibayar dengan jatuh tempo paling awal. */
function NextInvoice() {
  const { data } = useMyInvoices()
  if (!data) return null
  const unpaid = data.filter(isOpen)
  const next = unpaid.at(-1) // Daftarnya urut dari jatuh tempo paling baru.
  if (!next) {
    const waiting = data.some((v) => v.status === 'menunggu')
    return (
      <p className="rounded-card bg-sky-soft p-6 font-medium text-sky-deep">
        {waiting ? 'Bukti bayar kamu sedang diperiksa pemilik.' : 'Tidak ada tagihan yang harus dibayar sekarang.'}
      </p>
    )
  }
  const late = next.status === 'telat'
  return (
    <section className="flex flex-wrap items-center justify-between gap-5 rounded-card bg-ink p-6 text-white md:p-8">
      <div>
        <h2 className="text-white/75">
          {invoiceTitle(next)}
          {unpaid.length > 1 && `, dan ${unpaid.length - 1} lainnya`}
        </h2>
        <p className="mt-1 text-3xl font-semibold tracking-tight">{next.paid > 0 && 'Sisa '}
          {formatRupiah(next.remaining)}</p>
        <p className="mt-2 font-medium">
          {late ? 'Sudah lewat jatuh tempo' : 'Jatuh tempo'} {formatDate(next.due_date)}
        </p>
      </div>
      <ButtonLink to="/penyewa/tagihan" variant="light">
        {late ? 'Bayar sekarang' : 'Lihat tagihan'}
      </ButtonLink>
    </section>
  )
}

function LeaseCard({ lease: l }: { lease: MyLease }) {
  const facts = [
    ['Sejak', formatDate(l.start_date)],
    ['Sewa per bulan', l.monthly_rent > 0 ? formatRupiah(l.monthly_rent) : 'Gratis'],
    ...(l.monthly_rent > 0 ? [['Jatuh tempo', `Tanggal ${l.due_day}`]] : []),
    ...(l.deposit > 0 ? [['Deposit', formatRupiah(l.deposit)]] : []),
  ]
  return (
    <Card>
      <h2 className="text-xl font-semibold">
        {l.unit_name}, {l.property_name}
      </h2>
      <p className="mt-1 text-muted">
        {l.address}, {l.city}
      </p>
      <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="mt-1 font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {l.rules.length > 0 && (
        <div className="mt-7 border-t border-line pt-6">
          <h3 className="font-semibold">Peraturan</h3>
          <ul className="mt-3 grid list-disc gap-2 pl-5 leading-relaxed marker:text-muted">
            {l.rules.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  )
}
