import { Check, ChevronRight, CircleAlert, FileCheck, MessageSquare, Wrench, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { AdminState, Card, LoadFailed } from '../../components/AdminState'
import { RecordPaymentDialog } from '../../components/BillingDialogs'
import { ButtonLink } from '../../components/ButtonLink'
import { ExpenseDialog } from '../../components/ExpenseDialog'
import { InvoiceRow } from '../../components/InvoiceRow'
import { Skeleton } from '../../components/Loading'
import { MoneyChart, MoneyTable } from '../../components/MoneyChart'
import { PageTitle } from '../../components/PageTitle'
import { useMe } from '../../lib/auth'
import { isOpen, useOpenInvoices } from '../../lib/billing'
import { formatRupiah } from '../../lib/catalog'
import { formatDate, today } from '../../lib/dates'
import { toMonthTotals, useSummary, type Summary } from '../../lib/reports'
import { useSetupHidden, useSetupSteps } from '../../lib/setup'

const shownInvoices = 5

export function SummaryPage() {
  const { data: user } = useMe()
  const { data, error, refetch } = useSummary()
  if (!data) return <AdminState title="Beranda" error={error} onRetry={() => void refetch()} />

  return (
    <div className="max-w-5xl">
      <PageTitle title="Beranda">
        Halo {user?.name}, ini keadaan per {formatDate(today())}.
      </PageTitle>
      {data.units > 0 && (
        <div className="mt-6 flex flex-wrap gap-2">
          <RecordPaymentDialog look="primary" />
          <ExpenseDialog look="plain" />
          <ButtonLink to="/admin/penyewa/baru" variant="light">
            Isi penyewa baru
          </ButtonLink>
        </div>
      )}
      <div className="mt-8 grid gap-8">
        <Setup />
        {data.units > 0 && (
          <>
            <Todo summary={data} />
            <DueSoon />
            <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.6fr]">
              <Occupancy summary={data} />
              <Money summary={data} />
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/** Panduan memulai. Hilang sendiri setelah semuanya terisi. */
function Setup() {
  const steps = useSetupSteps()
  const { hidden, hide } = useSetupHidden()
  if (!steps) return null
  const done = steps.filter((s) => s.done).length
  if (done === steps.length || (hidden && steps[0].done)) return null
  const next = steps.find((s) => !s.done)

  return (
    <section className="rounded-card bg-sky-soft p-5 sm:p-6 md:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Lengkapi dulu supaya siap dipakai</h2>
          <p className="mt-1 text-sky-deep">
            {done} dari {steps.length} selesai
          </p>
        </div>
        {steps[0].done && (
          <button type="button" onClick={hide} className="min-h-11 rounded-control px-3 text-sm font-semibold text-sky-deep transition-colors hover:bg-white">
            Sembunyikan
          </button>
        )}
      </div>
      <ol className="mt-5 grid gap-2">
        {steps.map((step, i) => (
          <li key={step.title}>
            {step.done ? (
              <p className="flex items-center gap-3 px-4 py-2 text-muted">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-sky-deep text-white">
                  <Check className="size-4" aria-hidden="true" />
                  <span className="sr-only">Selesai:</span>
                </span>
                {step.title}
              </p>
            ) : (
              <Link to={step.to} className={`flex items-center gap-3 rounded-control bg-white px-4 py-3 transition-colors hover:bg-white/70 ${step === next ? 'ring-2 ring-sky-deep' : ''}`}>
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-surface text-sm font-bold">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{step.title}</span>
                  <span className="block text-sm text-muted">{step.text}</span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
              </Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}

type Task = { count: number; to: string; text: string; icon: LucideIcon; urgent?: boolean }

function Todo({ summary: s }: { summary: Summary }) {
  const all: Task[] = [
    { count: s.pending_payments, to: '/admin/pembayaran', text: `${s.pending_payments} bukti transfer perlu diperiksa`, icon: FileCheck },
    { count: s.overdue_count, to: '/admin/tagihan?status=telat', text: `${s.overdue_count} tagihan telat, total ${formatRupiah(s.overdue_amount)}`, icon: CircleAlert, urgent: true },
    { count: s.new_inquiries, to: '/admin/permintaan', text: `${s.new_inquiries} permintaan survei atau booking baru`, icon: MessageSquare },
    { count: s.new_complaints, to: '/admin/keluhan', text: `${s.new_complaints} keluhan baru dari penyewa`, icon: Wrench },
  ]
  const tasks = all.filter((task) => task.count > 0)

  return (
    <section>
      <h2 className="mb-3 text-xl font-semibold">Perlu diurus</h2>
      {tasks.length === 0 ? (
        <p className="flex items-center gap-3 rounded-card bg-white p-5 leading-relaxed sm:px-6">
          <Check className="size-6 shrink-0 text-sky-deep" aria-hidden="true" />
          Semua beres. Tidak ada tagihan telat, bukti transfer, permintaan, atau keluhan yang menunggu.
        </p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {tasks.map(({ to, text, icon: Icon, urgent }) => (
            <li key={to}>
              <Link to={to} className="group flex h-full items-center gap-4 rounded-card bg-white p-4 font-semibold transition-colors hover:text-sky-deep sm:p-5">
                <span className={`grid size-11 shrink-0 place-items-center rounded-control ${urgent ? 'bg-danger-soft text-danger' : 'bg-sky-soft text-sky-deep'}`}>
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">{text}</span>
                <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Tagihan paling mendesak, supaya pembayaran bisa dicatat tanpa pindah halaman. */
function DueSoon() {
  const { data, error, refetch } = useOpenInvoices()
  const payable = data?.filter(isOpen)
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-xl font-semibold">Menunggu dibayar</h2>
        <Link to="/admin/tagihan" className="rounded py-1 text-sm font-semibold underline underline-offset-4">
          Semua tagihan
        </Link>
      </div>
      {error ? (
        <LoadFailed error={error} onRetry={() => void refetch()} />
      ) : !payable ? (
        <Skeleton />
      ) : payable.length === 0 ? (
        <p className="rounded-card bg-white p-5 leading-relaxed text-muted sm:px-6">Tidak ada. Tagihan berikutnya muncul sendiri menjelang jatuh tempo.</p>
      ) : (
        <div className="grid gap-3">
          {payable.slice(0, shownInvoices).map((invoice) => (
            <InvoiceRow key={invoice.id} invoice={invoice} />
          ))}
          {payable.length > shownInvoices && (
            <ButtonLink to="/admin/tagihan" variant="light">
              Lihat {payable.length - shownInvoices} tagihan lainnya
            </ButtonLink>
          )}
        </div>
      )}
    </section>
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
      <div className="mt-5">
        <ButtonLink to={empty > 0 ? '/admin/unit?status=tersedia' : '/admin/unit'} variant="quiet">
          {empty > 0 ? 'Lihat yang kosong' : 'Lihat semua'}
        </ButtonLink>
      </div>
    </Card>
  )
}

function Money({ summary }: { summary: Summary }) {
  const months = toMonthTotals(summary.months)
  return (
    <Card>
      <h2 className="mb-5 text-xl font-semibold">Uang masuk dan keluar</h2>
      <MoneyChart months={months} />
      <details className="mt-6">
        <summary className="min-h-11 cursor-pointer rounded py-2 text-sm font-semibold">Lihat angkanya</summary>
        <div className="mt-3">
          <MoneyTable months={months} />
        </div>
      </details>
    </Card>
  )
}
