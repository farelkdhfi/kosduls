import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { AdminState, Card } from '../../components/AdminState'
import { ButtonLink } from '../../components/ButtonLink'
import { MoneyChart, MoneyTable } from '../../components/MoneyChart'
import { PageTitle } from '../../components/PageTitle'
import { formatRupiah } from '../../lib/catalog'
import { toMonthTotals, useSummary, type Summary } from '../../lib/reports'

export function SummaryPage() {
  const { data, error, refetch } = useSummary()
  if (!data) return <AdminState title="Ringkasan" error={error} onRetry={() => void refetch()} />

  if (data.units === 0) {
    return (
      <div className="max-w-3xl">
        <PageTitle title="Ringkasan" />
        <div className="mt-8">
          <Card>
            <h2 className="text-xl font-semibold">Mulai dari properti pertama</h2>
            <p className="mt-2 mb-6 max-w-[60ch] leading-relaxed text-muted">
              Tambahkan kos atau kontrakan beserta kamarnya. Setelah ada penyewa, pemasukan dan tagihannya terangkum di sini.
            </p>
            <ButtonLink to="/admin/properti/baru">Tambah properti</ButtonLink>
          </Card>
        </div>
      </div>
    )
  }

  const months = toMonthTotals(data.months)
  return (
    <div className="max-w-5xl">
      <PageTitle title="Ringkasan" />
      <div className="mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Todo summary={data} />
        <Occupancy summary={data} />
      </div>
      <div className="mt-6">
        <Card>
          <h2 className="mb-5 text-xl font-semibold">Uang masuk dan keluar</h2>
          <MoneyChart months={months} />
          <details className="mt-6">
            <summary className="cursor-pointer rounded py-1 text-sm font-semibold">Lihat angkanya</summary>
            <div className="mt-3">
              <MoneyTable months={months} />
            </div>
          </details>
        </Card>
      </div>
    </div>
  )
}

function Todo({ summary: s }: { summary: Summary }) {
  const items = [
    { count: s.pending_payments, to: '/admin/pembayaran', text: `${s.pending_payments} bukti bayar menunggu diperiksa` },
    { count: s.overdue_count, to: '/admin/tagihan?status=telat', text: `${s.overdue_count} tagihan telat, total ${formatRupiah(s.overdue_amount)}` },
    { count: s.new_inquiries, to: '/admin/permintaan', text: `${s.new_inquiries} permintaan survei atau booking baru` },
    { count: s.new_complaints, to: '/admin/keluhan', text: `${s.new_complaints} keluhan baru dari penyewa` },
  ].filter((item) => item.count > 0)

  return (
    <Card>
      <h2 className="text-xl font-semibold">Perlu diurus</h2>
      {items.length === 0 ? (
        <p className="mt-3 leading-relaxed text-muted">Tidak ada. Tidak ada tagihan telat, dan semua permintaan serta keluhan sudah ditanggapi.</p>
      ) : (
        <ul className="mt-3 -mb-3 divide-y divide-line">
          {items.map((item) => (
            <li key={item.to}>
              <Link to={item.to} className="flex items-center justify-between gap-4 rounded py-4 font-medium transition-colors hover:text-sky-deep">
                {item.text}
                <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function Occupancy({ summary: s }: { summary: Summary }) {
  const empty = s.units - s.occupied - s.maintenance
  return (
    <Card>
      <h2 className="text-xl font-semibold">Hunian terisi</h2>
      <p className="mt-3 text-3xl font-semibold tracking-tight">
        {s.occupied} dari {s.units}
      </p>
      <div className="mt-4 h-3 overflow-hidden rounded-full bg-sky-soft" aria-hidden="true">
        <div className="h-full rounded-full bg-ink" style={{ width: `${(s.occupied / s.units) * 100}%` }} />
      </div>
      <p className="mt-4 text-sm text-muted">
        {empty} kosong{s.maintenance > 0 && `, ${s.maintenance} sedang diperbaiki`}
      </p>
      <Link to="/admin/unit" className="mt-3 inline-block rounded py-1 text-sm font-semibold underline underline-offset-4">
        Lihat semua unit
      </Link>
    </Card>
  )
}
