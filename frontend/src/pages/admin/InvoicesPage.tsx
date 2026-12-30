import { SlidersHorizontal } from 'lucide-react'
import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Empty, LoadFailed, Refreshing } from '../../components/AdminState'
import { AddInvoiceDialog } from '../../components/BillingDialogs'
import { ButtonLink } from '../../components/ButtonLink'
import { ChoiceGroup } from '../../components/ChoiceGroup'
import { SelectField } from '../../components/form'
import { InvoiceRow } from '../../components/InvoiceRow'
import { Skeleton } from '../../components/Loading'
import { PageTitle } from '../../components/PageTitle'
import { Pagination } from '../../components/Pagination'
import { SearchBox } from '../../components/SearchBox'
import { useInvoices, useOpenInvoices, type Invoice } from '../../lib/billing'
import { formatRupiah } from '../../lib/catalog'
import { formatPeriod, recentPeriods } from '../../lib/dates'
import { useSettings } from '../../lib/tenancy'

const views = [
  { value: 'terbuka', label: 'Belum lunas' },
  { value: 'telat', label: 'Telat' },
  { value: 'lunas', label: 'Lunas' },
  { value: 'dibatalkan', label: 'Dibatalkan' },
  { value: 'semua', label: 'Semua' },
]

type Filter = { period: string; type: string; q: string }

export function InvoicesPage() {
  const [params, setParams] = useSearchParams()
  const view = views.find((f) => f.value === params.get('status'))?.value ?? 'terbuka'
  const periods = recentPeriods()
  const filter: Filter = {
    period: periods.find((p) => p === params.get('bulan')) ?? '',
    type: ['kos', 'kontrakan'].find((t) => t === params.get('jenis')) ?? '',
    q: params.get('cari') ?? '',
  }
  const [more, setMore] = useState(false)
  const showMore = more || Boolean(filter.period || filter.type)
  const filtered = Boolean(filter.period || filter.type || filter.q)

  const go = useCallback(
    (next: Record<string, string>, replace = false) =>
      setParams((now) => new URLSearchParams(Object.entries({ ...Object.fromEntries(now), hal: '', ...next }).filter(([, v]) => v)), { replace, preventScrollReset: true }),
    [setParams],
  )
  const search = useCallback((cari: string) => go({ cari }, true), [go])

  return (
    <div className="max-w-5xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageTitle title="Tagihan">Tagihan sewa dibuat otomatis setiap bulan. Biaya lain bisa kamu tambahkan sendiri.</PageTitle>
        <AddInvoiceDialog look="primary" />
      </div>
      <div className="mt-8 grid gap-4">
        <ChoiceGroup legend="Status" hideLegend name="status" value={view} options={views} onChange={(status) => go({ status: status === 'terbuka' ? '' : status })} />
        <div className="grid items-end gap-3 sm:grid-cols-[1fr_11rem_11rem]">
          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              <SearchBox label="Cari penyewa atau unit" value={filter.q} onSearch={search} />
            </div>
            <button
              type="button"
              aria-expanded={showMore}
              aria-label="Saring menurut bulan atau jenis"
              onClick={() => setMore(!showMore)}
              className="grid size-12.5 shrink-0 place-items-center rounded-control border border-line bg-white aria-expanded:border-ink sm:hidden"
            >
              <SlidersHorizontal className="size-5" aria-hidden="true" />
            </button>
          </div>
          <div className={`grid-cols-2 gap-3 sm:contents ${showMore ? 'grid' : 'hidden'}`}>
            <SelectField label="Bulan" value={filter.period} onChange={(e) => go({ bulan: e.target.value })}>
              <option value="">Semua bulan</option>
              {periods.map((p) => (
                <option key={p} value={p}>
                  {formatPeriod(p)}
                </option>
              ))}
            </SelectField>
            <SelectField label="Jenis" value={filter.type} onChange={(e) => go({ jenis: e.target.value })}>
              <option value="">Semua jenis</option>
              <option value="kos">Kos</option>
              <option value="kontrakan">Kontrakan</option>
            </SelectField>
          </div>
        </div>
      </div>
      <div className="mt-8">
        {view === 'terbuka' ? (
          <OpenInvoices filter={filter} filtered={filtered} />
        ) : (
          <InvoiceList filter={filter} status={view === 'semua' ? '' : view} filtered={filtered} page={Math.max(1, Number.parseInt(params.get('hal') ?? '1') || 1)} onPage={(hal) => go({ hal: String(hal) })} />
        )}
      </div>
    </div>
  )
}

const groups: { title: string; has: (v: Invoice) => boolean }[] = [
  { title: 'Bukti transfer menunggu diperiksa', has: (v) => v.status === 'menunggu' },
  { title: 'Sudah lewat jatuh tempo', has: (v) => v.status === 'telat' },
  { title: 'Belum jatuh tempo', has: (v) => v.status !== 'menunggu' && v.status !== 'telat' },
]

/** Yang masih harus ditagih, dikelompokkan dari yang paling mendesak. */
function OpenInvoices({ filter, filtered }: { filter: Filter; filtered: boolean }) {
  const { data, error, isPlaceholderData, refetch } = useOpenInvoices(filter)
  const settings = useSettings()
  if (error) return <LoadFailed error={error} onRetry={() => void refetch()} />
  if (!data) return <Skeleton />
  if (data.length === 0) return filtered ? <NothingMatches /> : <AllPaid />
  const total = data.reduce((sum, v) => sum + v.remaining, 0)
  const lead = settings.data?.invoice_lead_days

  return (
    <Refreshing when={isPlaceholderData}>
      <p className="leading-relaxed">
        <span className="text-2xl font-semibold tracking-tight tabular-nums">{formatRupiah(total)}</span> <span className="text-muted">belum masuk dari {data.length} tagihan</span>
      </p>
      {groups.map(({ title, has }) => {
        const rows = data.filter(has)
        if (rows.length === 0) return null
        return (
          <section key={title} className="mt-8">
            <h2 className="mb-3 text-lg font-semibold">
              {title} <span className="font-normal text-muted">({rows.length})</span>
            </h2>
            <div className="grid gap-3">
              {rows.map((invoice) => (
                <InvoiceRow key={invoice.id} invoice={invoice} />
              ))}
            </div>
          </section>
        )
      })}
      {lead !== undefined && !filtered && (
        <p className="mt-8 text-sm leading-relaxed text-muted">Tagihan sewa berikutnya muncul sendiri {lead === 0 ? 'di hari jatuh temponya' : `${lead} hari sebelum jatuh tempo`}.</p>
      )}
    </Refreshing>
  )
}

const AllPaid = () => (
  <Empty title="Semua tagihan sudah lunas" action={<ButtonLink to="/admin/unit" variant="quiet">Lihat jatuh tempo berikutnya</ButtonLink>}>
    Tagihan bulan berikutnya muncul sendiri di sini menjelang jatuh tempo.
  </Empty>
)
const NothingMatches = () => <Empty title="Tidak ada tagihan yang cocok">Coba ganti pilihan bulan, jenis, atau kata pencariannya.</Empty>

type ListProps = { filter: Filter; status: string; filtered: boolean; page: number; onPage: (page: number) => void }

function InvoiceList({ filter, status, filtered, page, onPage }: ListProps) {
  const { data, error, isPlaceholderData, refetch } = useInvoices({ status, ...filter, page })
  if (error) return <LoadFailed error={error} onRetry={() => void refetch()} />
  if (!data) return <Skeleton />
  if (data.data.length === 0) {
    if (filtered) return <NothingMatches />
    if (status === 'telat') return <Empty title="Tidak ada tagihan yang telat">Kalau ada yang lewat jatuh tempo, tampilnya di sini.</Empty>
    return <Empty title="Belum ada tagihan di bagian ini">Tagihan pertama muncul setelah ada penyewa yang mulai menyewa.</Empty>
  }
  return (
    <Refreshing when={isPlaceholderData}>
      <h2 className="sr-only">Daftar tagihan</h2>
      <div className="grid gap-3">
        {data.data.map((invoice) => (
          <InvoiceRow key={invoice.id} invoice={invoice} />
        ))}
      </div>
      <Pagination page={page} pages={Math.ceil(data.meta.total / data.meta.per_page)} onChange={onPage} />
    </Refreshing>
  )
}
